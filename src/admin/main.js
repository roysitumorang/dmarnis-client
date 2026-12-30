// The admin: a router, a frame around each view, and one place for events.
//
// A view is an async function that gets { params, query } and returns
//   { title, body, actions?, submit?, mount?, leaving? }
// actions run for data-action buttons, submit for the view's forms by data-form,
// mount after it is on screen, and leaving() can object to going away.
import { html } from "/_app/shared/html.js";
import { api, ApiError } from "./api.js";
import { showErrors, values } from "./forms.js";
import { state } from "./state.js";
import * as account from "./views/account.js";
import * as articles from "./views/articles.js";
import * as assets from "./views/assets.js";
import * as comments from "./views/comments.js";
import * as changes from "./views/history.js";
import * as overview from "./views/overview.js";
import * as sections from "./views/sections.js";
import * as setup from "./views/setup.js";
import * as trash from "./views/trash.js";
import * as users from "./views/users.js";

const routes = [
  ["/account/login", account.login, { open: true }],
  ["/account/password", account.password, { open: true }],
  ["/admin", overview.index],
  ["/admin/articles", articles.index],
  ["/admin/articles/new", articles.edit],
  ["/admin/articles/:id", articles.edit],
  ["/admin/articles/:id/preview", articles.preview],
  ["/admin/articles/:id/views", articles.views],
  ["/admin/trash", trash.index],
  ["/admin/history", changes.index],
  ["/admin/comments", comments.index],
  ["/admin/comments/:id", comments.edit],
  ["/admin/assets", assets.index],
  ["/admin/assets/new", assets.upload],
  ["/admin/assets/:id", assets.edit],
  ["/admin/sections", sections.index],
  ["/admin/sections/:id", sections.edit],
  ["/admin/users", users.index],
  ["/admin/users/new", users.edit],
  ["/admin/users/:id", users.edit],
  ["/admin/redirects", setup.redirects],
  ["/admin/settings", setup.settings],
  ["/admin/sites", setup.sites],
  ["/admin/sites/new", setup.site],
  ["/admin/sites/:id", setup.site],
].map(([pattern, view, options = {}]) => ({
  view, ...options, regexp: new RegExp(`^${pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`),
}));

const root = document.getElementById("app");
let current = {};
let message = null;
let visit = 0;

const find = (path) => {
  for (const route of routes) {
    const match = path.match(route.regexp);
    if (match) return { route, params: { ...match.groups } };
  }
  return null;
};

// The next page shows this once.
export const flash = (text, kind = "notice") => { message = { text, kind }; };

const showFlash = () => {
  const box = root.querySelector("#flash");
  if (!box) return;
  box.innerHTML = message ? html`<p class="flash flash-${message.kind}">${message.text}</p>` : "";
  if (message?.kind === "alert") box.scrollIntoView({ block: "nearest" });
  message = null;
};

export const go = async (url, { replace = false, force = false } = {}) => {
  if (!force && current.leaving?.() && !confirm("You have changes that aren't saved. Leave anyway?")) return;
  history[replace ? "replaceState" : "pushState"](null, "", url);
  await show();
};

export const refresh = () => show({ keepScroll: true });

const askToLogIn = () => {
  const from = location.pathname + location.search;
  const next = from.startsWith("/admin") ? `?next=${encodeURIComponent(from)}` : "";
  return go(`/account/login${next}`, { replace: true, force: true });
};

const NAVIGATION = [
  ["Overview", "/admin"], ["Articles", "/admin/articles"], ["Comments", "/admin/comments"], ["Assets", "/admin/assets"],
  ["Sections", "/admin/sections", "site_admin"], ["Users", "/admin/users", "site_admin"], ["Redirects", "/admin/redirects", "site_admin"],
  ["Settings", "/admin/settings", "site_admin"], ["History", "/admin/history", "site_admin"], ["Trash", "/admin/trash"], ["Sites", "/admin/sites", "global_admin"],
];

const frame = (body) => {
  const { session } = state;
  const path = location.pathname;
  const active = (href) => href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`);
  return html`
<a class="skip" href="#main">Skip to content</a>
<header class="top"><strong><a href="/admin">${session.site.title}</a></strong>
<span class="top-links"><a href="/">View site</a><a href="/admin/users/${session.user.id}">${session.user.login}</a><button type="button" class="link" data-action="logout">Log out</button></span></header>
<nav class="main" aria-label="Admin">${NAVIGATION.filter(([, , right]) => !right || session[right]).map(([name, href]) =>
    html`<a href="${href}"${active(href) && html` aria-current="page"`}>${name}</a>`)}</nav>
<main id="main"><div id="flash" role="status"></div>${body}</main>`;
};

const show = async ({ keepScroll = false } = {}) => {
  const number = ++visit;
  const found = find(location.pathname.replace(/(.)\/$/, "$1"));
  document.body.classList.add("busy");
  try {
    if (!found?.route.open && !state.session) state.session = await api.get("/session");
    const view = found
      ? await found.route.view({ params: found.params, query: Object.fromEntries(new URLSearchParams(location.search)) })
      : { title: "Not found", body: html`<h1 tabindex="-1">This page doesn't exist</h1>` };
    if (number !== visit || !view) return; // something newer was opened meanwhile

    current.unmount?.();
    current = view;
    document.title = state.session && !found?.route.open ? `${view.title} · ${state.session.site.title}` : view.title;
    root.innerHTML = found?.route.open ? html`<div class="simple"><main class="card" id="main"><div id="flash" role="status"></div>${view.body}</main></div>` : frame(view.body);
    showFlash();
    if (!keepScroll) {
      scrollTo(0, 0);
      (root.querySelector("[autofocus]") ?? root.querySelector("h1"))?.focus();
      root.querySelector("nav.main [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
    }
    current.unmount = view.mount?.(root);
  } catch (error) {
    if (number === visit) await fail(error);
  } finally {
    if (number === visit) document.body.classList.remove("busy");
  }
};

const fail = async (error, form) => {
  if (error instanceof ApiError && error.status === 401) {
    state.session = null;
    return askToLogIn();
  }
  if (!(error instanceof ApiError)) console.error(error);
  flash(error.message, "alert");
  if (form) showErrors(form, error.fields ?? {});
  if (root.querySelector("#flash")) return showFlash();
  root.innerHTML = html`<div class="simple"><main class="card"><div id="flash" role="status"></div><p><a href="/admin">Back to the overview</a></p></main></div>`;
  showFlash();
};

const logout = async () => {
  await api.delete("/session");
  state.session = null;
  flash("You're logged out.");
  await go("/account/login", { force: true });
};

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (button) {
    if (button.dataset.confirm && !confirm(button.dataset.confirm)) return;
    const run = button.dataset.action === "logout" ? logout : current.actions?.[button.dataset.action];
    button.disabled = true;
    try {
      await run?.(button);
    } catch (error) {
      await fail(error);
    } finally {
      button.disabled = false;
    }
    return;
  }

  const anchor = event.target.closest("a[href]");
  if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (anchor.target || anchor.origin !== location.origin || anchor.getAttribute("href").startsWith("#") || !find(anchor.pathname)) return;
  event.preventDefault();
  await go(anchor.href);
});

document.addEventListener("submit", async (event) => {
  const form = event.target;
  const run = current.submit?.[form.dataset.form];
  if (!run) return;
  event.preventDefault();
  if (form.dataset.sending) return;
  form.dataset.sending = "true";
  try {
    showErrors(form, {});
    await run(values(form), form, event.submitter);
  } catch (error) {
    await fail(error, form);
  } finally {
    delete form.dataset.sending;
  }
});

// The address has already changed here, so this can only put it back.
let shownUrl = location.href;
addEventListener("popstate", async () => {
  if (current.leaving?.() && !confirm("You have changes that aren't saved. Leave anyway?")) return history.pushState(null, "", shownUrl);
  await show();
});
new MutationObserver(() => { shownUrl = location.href; }).observe(root, { childList: true });
addEventListener("beforeunload", (event) => { if (current.leaving?.()) event.preventDefault(); });

show();
