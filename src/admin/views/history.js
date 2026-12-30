import { api, query as search } from "../api.js";
import { go } from "../main.js";
import { options } from "../forms.js";
import { empty, heading, html, link, time } from "../ui.js";
import { state } from "../state.js";

const TABLES = {
  articles: "Article", comments: "Comment", assets: "File", sections: "Section", redirects: "Redirect", sites: "Site", memberships: "Membership",
  users: "User", tags: "Tag", taggings: "Tag on an item", assigned_sections: "Article in a section", assigned_assets: "File on an article",
};
// The rest belong to no single site, so only global administrators see them.
const SHARED = ["users", "tags", "taggings", "assigned_sections", "assigned_assets"];
const PAGES = { articles: "articles", comments: "comments", assets: "assets", sections: "sections", users: "users" };
const ACTIONS = { create: "added", update: "changed", trash: "deleted", restore: "restored", delete: "removed" };

const fieldName = (field) => {
  const words = field.replace(/_(id|by|at)$/, "").replaceAll("_", " ");
  return words[0].toUpperCase() + words.slice(1);
};
const shown = (value) => {
  if (value === null || value === undefined || value === "") return html`<em>empty</em>`;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(value)) return time(value);
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

const difference = ({ action, changes }) => {
  if (changes.length === 0) return "";
  const edited = action === "update";
  const count = `${changes.length} ${changes.length === 1 ? "field" : "fields"}`;
  return html`<details${edited && changes.length < 4 && html` open`}><summary>${count}</summary>
<dl class="changes">${changes.map((change) => html`<dt>${fieldName(change.field)}</dt>
<dd>${edited ? html`<del><span class="hidden">Before: </span>${shown(change.old)}</del><ins><span class="hidden">After: </span>${shown(change.new)}</ins>` : shown(action === "delete" ? change.old : change.new)}</dd>`)}</dl></details>`;
};

const entry = (item, query) => {
  const what = TABLES[item.table] ?? item.table;
  const page = PAGES[item.table];
  const gone = item.action === "trash" || item.action === "delete";
  return html`<li><div class="grow">
<p><strong>${item.user ?? "Visitor or system"}</strong> ${ACTIONS[item.action]} ${what.toLowerCase()} ${item.name && html`“${page && !gone ? link(`/admin/${page}/${item.row_id}`, item.name) : item.name}”`}${item.action === "delete" && " for good"}</p>
${difference(item)}</div>
<span class="row-actions">${time(item.created_at)}${!query.row_id && link(`/admin/history${search({ table: item.table, row_id: item.row_id })}`, "All its changes")}</span></li>`;
};

export const index = async ({ query }) => {
  const [{ items, next }, users] = await Promise.all([api.get(`/admin/history${search(query)}`), api.get("/admin/users")]);
  const tables = Object.entries(TABLES).filter(([value]) => state.session.global_admin || !SHARED.includes(value)).map(([value, label]) => ({ value, label }));
  const subject = query.row_id && items.find((item) => item.name)?.name;
  return {
    title: "History",
    body: html`${heading(subject ? `History of ${subject}` : "History", query.row_id && link("/admin/history", "All history"))}
<p class="muted">Every change of the last year.</p>
${!query.row_id && html`<form class="filters" data-form="find">
<select name="table" aria-label="What">${options([{ value: "", label: "Everything" }, ...tables], query.table)}</select>
<select name="kind" aria-label="Kind of change">${options([{ value: "", label: "Any change" }, ...Object.entries(ACTIONS).map(([value, label]) => ({ value, label: label[0].toUpperCase() + label.slice(1) }))], query.kind)}</select>
<select name="user_id" aria-label="Who">${options([{ value: "", label: "Anyone" }, ...users.map(({ id, login }) => ({ value: id, label: login }))], query.user_id)}</select>
<button>Show</button></form>`}
${items.length === 0 ? empty("No changes to show.") : html`<ul class="list history">${items.map((item) => entry(item, query))}</ul>`}
${(next || query.before) && html`<nav class="pager" aria-label="Pages">${query.before ? link(`/admin/history${search({ ...query, before: null })}`, "Newest") : html`<span>Newest</span>`}${next ? link(`/admin/history${search({ ...query, before: next })}`, "Older") : html`<span>Older</span>`}</nav>`}`,
    submit: { find: (fields) => go(`/admin/history${search(fields)}`) },
  };
};
