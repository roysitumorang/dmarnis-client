import { api, query as search } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { action, empty, heading, html, list, pager, time } from "../ui.js";
import { forgetOptions } from "../state.js";

const TYPES = {
  articles: { name: "Articles", one: "article", back: (id) => `/admin/articles/${id}`, warning: "Delete this article and its comments for good?" },
  comments: { name: "Comments", one: "comment", back: () => "/admin/comments?filter=all" },
  assets: { name: "Assets", one: "file", back: (id) => `/admin/assets/${id}` },
  sections: { name: "Sections", one: "section", back: (id) => `/admin/sections/${id}` },
  redirects: { name: "Redirects", one: "redirect", back: () => "/admin/redirects" },
  sites: { name: "Sites", one: "site", back: (id) => `/admin/sites/${id}` },
};

export const index = async ({ query }) => {
  const page = await api.get(`/admin/trash${search(query)}`);
  const type = TYPES[page.type];
  const path = (id) => `/admin/trash/${id}?type=${page.type}`;
  return {
    title: "Trash",
    body: html`${heading("Trash")}
<nav class="tabs" aria-label="Type">${page.types.map((key) => html`<a href="/admin/trash?type=${key}"${key === page.type && html` aria-current="true"`}>${TYPES[key].name}</a>`)}</nav>
<p class="muted">What's here is hidden from the site and can be restored. After ${page.days} days it's deleted for good.</p>
${page.items.length === 0 ? empty(`No deleted ${type.name.toLowerCase()}.`) : list(page.items, (item) => html`
<li><div class="grow"><strong>${item.title}</strong><p class="muted">${item.detail}</p><p class="muted">Deleted ${item.deleted_by && html`by ${item.deleted_by} `}${time(item.deleted_at)}</p></div>
${item.can_remove && html`<span class="row-actions">${action("restore", "Restore", { id: item.id }, { label: `Restore ${item.title}` })}${page.type !== "sites" && action("erase", "Delete for good", { id: item.id }, { danger: true, label: `Delete ${item.title} for good`, confirm: type.warning ?? `Delete this ${type.one} for good?` })}</span>`}</li>`)}
${pager(page, "/admin/trash", query)}`,
    actions: {
      restore: async ({ dataset }) => {
        await api.patch(path(dataset.id));
        if (page.type === "sections") forgetOptions();
        flash(`The ${type.one} is back.`);
        await go(type.back(dataset.id));
      },
      erase: async ({ dataset }) => {
        await api.delete(path(dataset.id));
        flash(`The ${type.one} was deleted for good.`);
        await refresh();
      },
    },
  };
};
