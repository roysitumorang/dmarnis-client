// Redirects, settings and sites.
import { api, query as search } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { checkbox, commentAges, input, select } from "../forms.js";
import { action, badge, buttonLink, empty, heading, html, link, list, pager } from "../ui.js";
import { forgetOptions, loadOptions, state } from "../state.js";

export const redirects = async () => {
  const items = await api.get("/admin/redirects");
  return {
    title: "Redirects",
    body: html`${heading("Redirects")}
<p class="muted">Use * to match anything and ? to match one part of the path. $1, $2 and so on put the matches in the new address. The first match wins. Automatic ones appear when a published article's address changes.</p>
${items.length === 0 ? empty("No redirects yet.") : list(items, (item) => html`
<li><div class="grow"><code>/${item.source}</code> → ${item.target ? html`<code>${item.target}</code>` : "Not found"} ${item.automatic && badge("Automatic")}</div>
<span class="row-actions">${action("remove", "Remove", { id: item.id }, { danger: true })}</span></li>`)}
<h2>Add a redirect</h2>
<form class="narrow" data-form="redirect">
${input("source", "Old path", "", { required: true, placeholder: "archive/*" })}
${input("target", "New address", "", { placeholder: "/blog/$1", hint: "Leave blank to answer \"not found\"." })}
<div class="actions"><button>Add redirect</button></div></form>`,
    actions: { remove: async ({ dataset }) => { await api.delete(`/admin/redirects/${dataset.id}`); await refresh(); } },
    submit: { redirect: async (redirect) => { await api.post("/admin/redirects", { redirect }); flash("The redirect was added."); await refresh(); } },
  };
};

export const settings = async () => {
  const [{ filters, timezones }, site] = await Promise.all([loadOptions(), api.get("/admin/settings")]);
  return {
    title: "Settings",
    body: html`${heading("Settings")}
<form class="narrow" data-form="settings">
<h2>Site</h2>
${input("title", "Title", site.title, { required: true })}
${input("subtitle", "Subtitle", site.subtitle)}
${input("email", "Contact email", site.email, { type: "email" })}
${input("lang", "Language", site.lang, { hint: "A code such as en or id." })}
${select("timezone", "Time zone", site.timezone, timezones)}
${select("filter", "Text format for comments", site.filter, filters)}
${input("articles_per_page", "Articles per page", site.articles_per_page, { type: "number", min: 1, max: 100, hint: "Used for search and tag pages." })}
<h2>Comments</h2>
${select("comment_age", "New articles", site.comment_age, commentAges(site.comment_age), { "data-number": true })}
${checkbox("approve_comments", "Publish comments without review", site.approve_comments)}
${input("akismet_key", "Akismet key", site.akismet_key, { hint: "With a key and an address, Akismet decides instead." })}
${input("akismet_url", "Site address for Akismet", site.akismet_url, { type: "url" })}
<h2>Addresses</h2>
${input("permalink_style", "Article address", site.permalink_style, { hint: "Use :year, :month, :day, :permalink and :id. Changing it breaks existing links unless you add redirects." })}
${input("search_path", "Search path", site.search_path)}
${input("tag_path", "Tag path", site.tag_path)}
<div class="actions"><button>Save settings</button></div>
</form>`,
    submit: {
      settings: async (fields) => {
        await api.patch("/admin/settings", { site: fields });
        state.session = null; // holds the title and time zone, so fetch it again
        forgetOptions();
        flash("Settings saved.");
        await refresh();
      },
    },
  };
};

export const sites = async ({ query }) => {
  const page = await api.get(`/admin/sites${search(query)}`);
  return {
    title: "Sites",
    body: html`${heading("Sites", buttonLink("/admin/sites/new", "New site"))}
<form class="filters" data-form="find"><input type="search" name="q" value="${query.q}" placeholder="Host or title" aria-label="Search"><button>Find</button></form>
${page.items.length === 0 ? empty("No sites match.") : list(page.items, (site) => html`<li><div class="grow">${link(`/admin/sites/${site.id}`, site.title)} <span class="muted">${site.host}</span></div></li>`)}
${pager(page, "/admin/sites", query)}`,
    submit: { find: (fields) => go(`/admin/sites${search(fields)}`) },
  };
};

export const site = async ({ params: { id } }) => {
  const [{ timezones }, record] = await Promise.all([loadOptions(), id ? api.get(`/admin/sites/${id}`) : { timezone: "UTC" }]);
  return {
    title: id ? record.title : "New site",
    body: html`${heading(id ? record.title : "New site")}
<form class="narrow" data-form="site">
${input("title", "Title", record.title, { required: true })}
${input("subtitle", "Subtitle", record.subtitle)}
${input("host", "Host", record.host, { required: true, autocapitalize: "none", hint: "The domain visitors use, without https:// or www." })}
${input("email", "Contact email", record.email, { type: "email" })}
${select("timezone", "Time zone", record.timezone, timezones)}
<div class="actions"><button>Save</button></div>
</form>
${id && !record.current && html`<h2>Delete this site</h2><p>This permanently deletes its articles, comments and files.</p>
<form class="inline" data-form="remove"><input name="confirm_host" required placeholder="${record.host}" aria-label="Type ${record.host} to confirm"><button class="danger">Delete site</button></form>`}`,
    submit: {
      site: async (fields) => {
        await (id ? api.patch(`/admin/sites/${id}`, { site: fields }) : api.post("/admin/sites", { site: fields }));
        if (record.current) state.session = null;
        flash(`${fields.host} was ${id ? "updated" : "created"}.`);
        await go("/admin/sites");
      },
      remove: async (fields) => {
        await api.delete(`/admin/sites/${id}`, fields);
        flash(`${record.host} was deleted.`);
        await go("/admin/sites");
      },
    },
  };
};
