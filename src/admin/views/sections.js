import { api } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { input, select } from "../forms.js";
import { plural } from "/_app/shared/page.js";
import { action, empty, heading, html, link, makeSortable, sortable, status } from "../ui.js";
import { forgetOptions } from "../state.js";

const form = (section = { articles_per_page: 15, archive_path: "archives" }) => html`
<form class="narrow" data-form="section">
${input("name", "Name", section.name, { required: true })}
${!section.home && input("path", "Path", section.path, { hint: "Such as about or docs/install. Leave blank to use the name." })}
${select("paged", "Type", section.paged ?? false, [{ value: false, label: "Blog" }, { value: true, label: "Pages" }])}
${input("articles_per_page", "Articles per page", section.articles_per_page, { type: "number", min: 1, max: 100 })}
${input("archive_path", "Archive path", section.archive_path)}
<div class="actions"><button>${section.id ? "Save" : "Create section"}</button></div>
</form>`;

export const index = async () => {
  const sections = await api.get("/admin/sections");
  let sorting = {};
  return {
    title: "Sections",
    body: html`${heading("Sections")}
<p class="muted">Blog sections list articles by date. Page sections show one article at a time, in the order you choose. Drag to reorder, or use the arrow buttons.</p>
${sortable(sections.map((section) => ({ ...section, extra: !section.home && action("remove", "Delete", { id: section.id }, { danger: true, confirm: "Delete this section? Its articles are kept." }) })),
      (section) => html`${link(`/admin/sections/${section.id}`, section.name)} <span class="muted">/${section.path} · ${section.paged ? "Pages" : "Blog"} · ${plural(section.articles_count, "article")}</span>`, "name")}
<h2>New section</h2>${form()}`,
    mount: (root) => { sorting = makeSortable(root, (ids) => api.put("/admin/sections/order", { ids }).then(forgetOptions)); },
    actions: {
      move: (button) => sorting.move(button),
      remove: async ({ dataset }) => { await api.delete(`/admin/sections/${dataset.id}`); forgetOptions(); await refresh(); },
    },
    submit: {
      section: async (section) => {
        await api.post("/admin/sections", { section });
        forgetOptions();
        flash(`Section "${section.name}" was created.`);
        await refresh();
      },
    },
  };
};

export const edit = async ({ params: { id } }) => {
  const section = await api.get(`/admin/sections/${id}`);
  let sorting = {};
  return {
    title: section.name,
    body: html`${heading(section.name)}${form(section)}
${section.paged && html`<h2>Page order</h2><p class="muted">The first page is shown at /${section.path}.</p>
${section.articles.length === 0 ? empty("No pages yet.") : sortable(section.articles, (article) => html`${link(`/admin/articles/${article.id}`, article.title)} ${status(article)}`, "title")}`}`,
    mount: (root) => { sorting = makeSortable(root, (ids) => api.put(`/admin/sections/${id}/article_order`, { ids })); },
    actions: { move: (button) => sorting.move(button) },
    submit: {
      section: async (fields) => {
        await api.patch(`/admin/sections/${id}`, { section: fields });
        forgetOptions();
        flash(`Section "${fields.name}" was updated.`);
        await go("/admin/sections");
      },
    },
  };
};
