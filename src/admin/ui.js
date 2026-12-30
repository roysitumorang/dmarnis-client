import { html, raw } from "/_app/shared/html.js";
import { formatDateTime } from "/_app/shared/dates.js";
import { query } from "./api.js";
import { state } from "./state.js";

export const time = (iso) => iso && html`<time datetime="${iso}">${formatDateTime(iso, state.session?.site.timezone)}</time>`;
export const heading = (title, ...actions) => html`<div class="heading"><h1 tabindex="-1">${title}</h1><span class="row-actions">${actions}</span></div>`;
export const link = (href, text) => html`<a href="${href}">${text}</a>`;
export const buttonLink = (href, text) => html`<a class="button" href="${href}">${text}</a>`;
export const empty = (text) => html`<p class="empty">${text}</p>`;
export const list = (items, row) => html`<ul class="list">${items.map(row)}</ul>`;
export const size = (bytes) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

// A button that runs one of the view's actions. confirm asks first.
export const action = (name, text, data = {}, { danger, confirm, label } = {}) => html`<button type="button" class="link${danger && " danger"}" data-action="${name}"${Object.entries(data).map(([key, value]) => html` data-${key}="${value}"`)}${confirm && html` data-confirm="${confirm}"`}${label && html` aria-label="${label}"`}>${text}</button>`;

export const badge = (text, draft) => html`<span class="badge${draft && " badge-draft"}">${text}</span>`;
export const status = (article) => ({ draft: badge("Draft", true), scheduled: badge("Scheduled", true) })[article.status];

export const pager = ({ page, pages }, path, filters = {}) => {
  if (pages < 2) return "";
  const to = (number, text) => number < 1 || number > pages ? html`<span>${text}</span>` : link(`${path}${query({ ...filters, page: number })}`, text);
  return html`<nav class="pager" aria-label="Pages">${to(page - 1, "Newer")}<span>Page ${page} of ${pages}</span>${to(page + 1, "Older")}</nav>`;
};

export const thumbnail = (asset) => asset.thumbnail_url
  ? html`<img src="${asset.thumbnail_url}" alt="" loading="lazy">`
  : html`<span class="file-type">${asset.filename.includes(".") ? asset.filename.split(".").pop().toUpperCase() : "FILE"}</span>`;

const handles = (name) => html`${action("move", "↑", { step: -1 }, { label: `Move ${name} up` })}${action("move", "↓", { step: 1 }, { label: `Move ${name} down` })}`;
export const sortable = (items, row, name) => html`<ul class="list sortable">${items.map((item) => html`
<li data-id="${item.id}" draggable="true"><div class="grow">${row(item)}</div><span class="row-actions">${handles(item[name])}${item.extra}</span></li>`)}</ul>`;

// Drag and drop plus arrow buttons for a sortable() list. save gets the new ids.
export const makeSortable = (root, save) => {
  const element = root.querySelector(".sortable");
  if (!element) return {};
  let dragged;
  const ids = () => [...element.children].map((item) => item.dataset.id);
  element.addEventListener("dragstart", (event) => { dragged = event.target.closest("li"); });
  element.addEventListener("dragover", (event) => {
    const over = event.target.closest("li");
    if (!dragged || !over || over === dragged) return;
    event.preventDefault();
    const box = over.getBoundingClientRect();
    over[event.clientY > box.top + box.height / 2 ? "after" : "before"](dragged);
  });
  element.addEventListener("dragend", () => { if (dragged) save(ids()); dragged = null; });
  return {
    move: async (button) => {
      const item = button.closest("li");
      const up = button.dataset.step === "-1";
      const other = up ? item.previousElementSibling : item.nextElementSibling;
      if (!other) return;
      other[up ? "before" : "after"](item);
      button.focus();
      await save(ids());
    },
  };
};

export { html, raw };
