import { api, query as search } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { checkbox, commentAges, fill, input, options, select, textarea, values } from "../forms.js";
import { plural, renderDocument } from "/_app/shared/page.js";
import { action, buttonLink, empty, heading, html, link, list, pager, status, thumbnail, time } from "../ui.js";
import { loadOptions, state } from "../state.js";
import { autosave } from "../autosave.js";

const whole = (number) => number.toLocaleString();

export const index = async ({ query }) => {
  const [page, { sections }] = await Promise.all([api.get(`/admin/articles${search(query)}`), loadOptions()]);
  return {
    title: "Articles",
    body: html`
${heading("Articles", link("/admin/trash", "Trash"), buttonLink("/admin/articles/new", "New article"))}
<form class="filters" data-form="find">
<input type="search" name="q" value="${query.q}" placeholder="Search" aria-label="Search">
<select name="filter" aria-label="Search in">${options([{ value: "", label: "Everything" }, { value: "title", label: "Title" }, { value: "tags", label: "Tags" }, { value: "draft", label: "Drafts only" }], query.filter)}</select>
<select name="section" aria-label="Section">${options([{ value: "", label: "All sections" }, ...sections.map(({ id, name }) => ({ value: id, label: name }))], query.section)}</select>
<select name="sort" aria-label="Order">${options([{ value: "", label: "Newest first" }, { value: "views", label: "Most viewed first" }], query.sort)}</select>
<button>Find</button>
</form>
${page.items.length === 0 ? empty("No articles here.") : html`<div class="scroll"><table>
<thead><tr><th>Title</th><th>Sections</th><th>Author</th><th class="number">Views</th><th class="number">Comments</th><th>Published</th></tr></thead>
<tbody>${page.items.map((article) => html`<tr>
<td>${link(`/admin/articles/${article.id}`, article.title)} ${status(article)}</td><td>${article.sections.join(", ")}</td><td>${article.author}</td>
<td class="number"><a href="/admin/articles/${article.id}/views" aria-label="${plural(article.views, "view")} of ${article.title}">${whole(article.views)}</a></td>
<td class="number"><a href="/admin/comments?article_id=${article.id}" aria-label="${plural(article.comments_count, "comment")} on ${article.title}">${article.comments_count}</a></td>
<td>${time(article.published_at)}</td></tr>`)}</tbody></table></div>`}
${pager(page, "/admin/articles", query)}`,
    submit: { find: (fields) => go(`/admin/articles${search(fields)}`) },
  };
};

const localNow = () => {
  // The site's wall clock, in the format datetime-local inputs use.
  const parts = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: state.session.site.timezone }).format(new Date());
  return parts.replace(" ", "T");
};

export const edit = async ({ params: { id } }) => {
  const choices = await loadOptions();
  const home = choices.sections.find((section) => section.home);
  const [article, copies, assets] = await Promise.all([
    id ? api.get(`/admin/articles/${id}`) : { filter: state.session.user.filter, comment_age: choices.comment_age, published_at: localNow(), section_ids: home ? [home.id] : [] },
    api.get(`/admin/autosaves${search({ article_id: id })}`),
    id ? api.get("/admin/assets") : { items: [] },
  ]);
  const available = assets.items.filter((asset) => !article.assets?.some((attached) => attached.id === asset.id));
  let keeper;

  return {
    title: id ? article.title : "New article",
    body: html`
${id ? heading(html`Edit article ${status(article)}`, link(`/admin/articles/${id}/preview`, "Preview"), article.url && link(article.url, "View"),
      link(`/admin/comments?article_id=${id}`, "Comments"), link(`/admin/articles/${id}/views`, "Views"), article.can_remove && action("trash", "Move to trash", {}, { danger: true })) : heading("New article")}
<div id="copies">${copies.map((copy) => html`
<div class="flash flash-alert row-actions" data-copy="${copy.id}"><span>Unsaved copy of "${copy.title}" from ${time(copy.updated_at)}.</span>
${action("open", "Open it", { id: copy.id })}${action("discard", "Discard", { id: copy.id }, { danger: true, confirm: "Discard this unsaved copy?" })}</div>`)}</div>
<form class="columns" data-form="article">
<section>
${input("title", "Title", article.title, { required: true })}
${textarea("excerpt", "Excerpt", article.excerpt, { rows: 4, hint: "Optional. Shown in lists instead of the full text." })}
${textarea("body", "Body", article.body, { rows: 20 })}
${input("tag_list", "Tags", article.tag_list, { hint: "Separate tags with commas." })}
${textarea("meta_description", "Search description", article.meta_description, { rows: 2, maxlength: 300, hint: "Shown in search results and link previews. Leave blank to use the start of the article." })}
</section>
<aside>
<div class="actions"><button>Save</button><button name="draft" class="secondary">Save as draft</button></div>
<p class="muted" id="kept" role="status"></p>
${id && html`<label class="check"><input type="checkbox" id="minor"> Minor edit, don't keep a revision</label>`}
${input("published_at", "Publish at", article.published_at, { type: "datetime-local", hint: `${state.session.site.timezone} time. A future time schedules it.` })}
<fieldset><legend>Sections</legend>${choices.sections.map((section) => checkbox("section_ids", section.name, article.section_ids.includes(section.id), { value: section.id }))}</fieldset>
${select("filter", "Text format", article.filter, choices.filters)}
${select("comment_age", "Comments", article.comment_age, commentAges(article.comment_age), { "data-number": true })}
${input("permalink", "Permalink", article.permalink, { hint: "Leave blank to use the title. If you change it later, the old address redirects here." })}
</aside>
</form>
${id && html`<div class="columns">
<section>
<h2>Attached files</h2>
${article.assets.length === 0 ? html`<p class="muted">No files attached.</p>` : list(article.assets, (asset) => html`
<li><span class="asset-line">${thumbnail(asset)} ${asset.title}</span>
<form class="inline" data-form="label"><input type="hidden" name="id" value="${asset.id}"><input name="label" value="${asset.label}" placeholder="Label" aria-label="Label for ${asset.title}"><button class="link">Save label</button>
${action("detach", "Detach", { id: asset.id })}</form></li>`)}
${available.length > 0 && html`<form class="inline" data-form="label">
<select name="id" aria-label="File">${options(available.map((asset) => ({ value: asset.id, label: asset.title })))}</select>
<input name="label" placeholder="Label, e.g. podcast" aria-label="Label"><button>Attach</button></form>`}
</section>
<aside><h2>Revisions</h2><ul>${article.versions.map((version) => html`
<li>${action("version", `Revision ${version.version}`, { version: version.version })} <span class="muted">${version.updater}, ${time(version.created_at)}</span></li>`)}</ul></aside>
</div>`}`,

    mount: (root) => {
      const form = root.querySelector("[data-form=article]");
      keeper = autosave({ form, articleId: id, status: root.querySelector("#kept") });
      return keeper.stop;
    },
    leaving: () => keeper?.dirty(),

    actions: {
      open: async ({ dataset }) => {
        const copy = copies.find((candidate) => candidate.id === dataset.id);
        keeper.adopt(copy);
        flashHere(`This is your unsaved copy. Save to keep it.`, dataset.id);
      },
      discard: async ({ dataset }) => {
        await api.delete(`/admin/autosaves/${dataset.id}`);
        document.querySelector(`[data-copy="${dataset.id}"]`).remove();
      },
      version: async ({ dataset }) => {
        const { title, excerpt, body, filter } = await api.get(`/admin/articles/${id}/versions/${dataset.version}`);
        fill(document.querySelector("[data-form=article]"), { title, excerpt, body, filter });
        flashHere(`You're looking at revision ${dataset.version}. Save to bring it back.`);
        scrollTo(0, 0);
      },
      detach: async ({ dataset }) => {
        if (keeper.dirty() && !confirm("Detaching reloads this page, and you have changes that aren't saved. Go on?")) return;
        await api.delete(`/admin/articles/${id}/assets/${dataset.id}`);
        await refresh();
      },
      trash: async () => {
        await api.delete(`/admin/articles/${id}`);
        flash(`"${article.title}" is in the trash.`);
        await go("/admin/articles", { force: true });
      },
    },

    submit: {
      article: async (fields, form, submitter) => {
        keeper.pause();
        const body = { article: { ...fields, published_at: fields.published_at || null }, draft: submitter?.name === "draft", minor_edit: form.querySelector("#minor")?.checked ?? false, autosave_id: keeper.id };
        let saved;
        try {
          saved = id ? await api.patch(`/admin/articles/${id}`, body) : await api.post("/admin/articles", body);
        } catch (error) {
          keeper.resume();
          throw error;
        }
        flash(id ? "Your article was updated." : "Your article was saved.");
        await go(`/admin/articles/${saved.id}`, { replace: true, force: true });
      },
      label: async ({ id: asset, label }) => {
        if (keeper.dirty() && !confirm("This reloads the page, and you have changes that aren't saved. Go on?")) return;
        await api.put(`/admin/articles/${id}/assets/${asset}`, { label });
        await refresh();
      },
    },
  };
};

// Replaces the list of copies with a note, without redrawing the form.
const flashHere = (text, usedId) => {
  if (usedId) document.querySelector(`[data-copy="${usedId}"]`)?.remove();
  document.querySelector("#flash").innerHTML = html`<p class="flash flash-notice">${text}</p>`;
};

// Drawn by the same code visitors get, in a frame that can't run scripts.
export const preview = async ({ params: { id } }) => {
  const page = await api.get(`/admin/articles/${id}/preview`);
  return {
    title: `Preview of ${page.article.title}`,
    body: html`${heading("Preview", link(`/admin/articles/${id}`, "Back to editing"))}
<iframe class="preview" sandbox title="Preview of ${page.article.title}" srcdoc="${renderDocument(page)}"></iframe>`,
  };
};

// The bars show the shape, the largest day is labelled, every day can be pointed
// at or tabbed to, and the table has all the numbers.
export const views = async ({ params: { id } }) => {
  const { title, total, days } = await api.get(`/admin/articles/${id}/views`);
  const day = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
  const month = days.reduce((sum, { views: count }) => sum + count, 0);
  const most = Math.max(...days.map(({ views: count }) => count));
  const peak = days.findIndex(({ views: count }) => count === most);
  return {
    title: `Views of ${title}`,
    body: html`${heading("Views", link(`/admin/articles/${id}`, "Back to the article"))}
<p>${title}</p>
<dl class="figures"><div><dt>Last ${days.length} days</dt><dd>${whole(month)}</dd></div><div><dt>All time</dt><dd>${whole(total)}</dd></div></dl>
${month === 0 ? empty(`Nobody has opened this in the last ${days.length} days.`) : html`<figure class="chart">
<figcaption>Views per day</figcaption>
<div class="bars">${days.map(({ date, views: count }, index) => html`<div class="bar" tabindex="0" aria-label="${day(date)}: ${plural(count, "view")}">
<span class="tip" aria-hidden="true">${day(date)}<strong>${whole(count)}</strong></span>${index === peak && html`<span class="peak" aria-hidden="true">${whole(count)}</span>`}<i style="height:${(100 * count / most).toFixed(1)}%"></i></div>`)}</div>
<div class="axis" aria-hidden="true"><span>${day(days[0].date)}</span><span>${day(days[Math.floor(days.length / 2)].date)}</span><span>${day(days.at(-1).date)}</span></div>
</figure>
<details><summary>Show as a table</summary><div class="scroll"><table><thead><tr><th>Day</th><th class="number">Views</th></tr></thead>
<tbody>${days.toReversed().map(({ date, views: count }) => html`<tr><td>${day(date)}</td><td class="number">${whole(count)}</td></tr>`)}</tbody></table></div></details>`}
<p class="muted">Counts pages opened, not different people. Known bots and anyone logged in are left out.</p>`,
  };
};

export const trash = async ({ query }) => {
  const page = await api.get(`/admin/trash${search(query)}`);
  return {
    title: "Trash",
    body: html`
${heading("Trash", link("/admin/articles", "Back to articles"))}
<p class="muted">Articles here are hidden from the site. After ${page.days} days they're deleted for good, along with their comments.</p>
${page.items.length === 0 ? empty("The trash is empty.") : list(page.items, (article) => html`
<li><div class="grow">${article.title} <span class="muted">${article.author} · deleted ${time(article.deleted_at)} · ${plural(article.comments_count, "comment")}</span></div>
${article.can_remove && html`<span class="row-actions">${action("restore", "Restore", { id: article.id })}${action("erase", "Delete for good", { id: article.id }, { danger: true, confirm: "Delete this article and its comments for good?" })}</span>`}</li>`)}
${pager(page, "/admin/trash")}`,
    actions: {
      restore: async ({ dataset }) => { await api.patch(`/admin/trash/${dataset.id}`); flash("The article is back."); await go(`/admin/articles/${dataset.id}`); },
      erase: async ({ dataset }) => { await api.delete(`/admin/trash/${dataset.id}`); await refresh(); },
    },
  };
};
