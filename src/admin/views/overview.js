import { api } from "../api.js";
import { refresh } from "../main.js";
import { plural } from "/_app/shared/page.js";
import { action, buttonLink, empty, heading, html, link, list, time } from "../ui.js";

const VERBS = { publish: "created", edit: "edited", comment: "commented on" };

export const index = async () => {
  const { events, waiting_comments: waiting, drafts, users, most_read: mostRead } = await api.get("/admin/overview");
  return {
    title: "Overview",
    body: html`
${heading("Overview", buttonLink("/admin/articles/new", "New article"))}
<div class="columns">
<section>
<h2>Activity</h2>
${events.length === 0 ? empty("Nothing has happened yet. Write your first article to get started.") : list(events, (event) => html`
<li><div class="grow">${link(`/admin/articles/${event.article_id}`, `${event.actor} ${VERBS[event.mode]} ${event.title}`)}<p class="muted">${event.text}</p></div>
<span class="row-actions">${time(event.created_at)}${action("dismiss", "Dismiss", { id: event.id })}</span></li>`)}
</section>
<aside>
<h2>Waiting for you</h2><p>${link("/admin/comments", plural(waiting, "comment"))} to review</p>
<h2>Most read this week</h2>${mostRead.length === 0 ? html`<p class="muted">No views yet.</p>` : html`<ol>${mostRead.map((article) => html`<li>${link(`/admin/articles/${article.id}/views`, article.title)} <span class="muted">${plural(article.views, "view")}</span></li>`)}</ol>`}
<h2>Drafts</h2>${drafts.length === 0 ? html`<p class="muted">No drafts.</p>` : html`<ul>${drafts.map((draft) => html`<li>${link(`/admin/articles/${draft.id}`, draft.title)}</li>`)}</ul>`}
<h2>People</h2><p>${users.join(", ")}</p>
<p><a href="/admin/overview.xml">Activity feed</a></p>
</aside>
</div>`,
    actions: { dismiss: async ({ dataset }) => { await api.delete(`/admin/events/${dataset.id}`); await refresh(); } },
  };
};
