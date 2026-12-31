import { api, query as search } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { input, textarea } from "../forms.js";
import { plural } from "/_app/shared/page.js";
import { action, badge, empty, heading, html, link, list, pager, raw, time } from "../ui.js";

const TABS = [["unapproved", "Waiting"], ["approved", "Public"], ["all", "All"]];

export const index = async ({ query }) => {
  const { article_id: articleId } = query;
  const filter = query.filter ?? (articleId ? "all" : "unapproved");
  const page = await api.get(`/admin/comments${search({ ...query, filter })}`);
  const act = (verb) => async ({ dataset }) => { await api.post(`/admin/comments/${dataset.id}/${verb}`); await refresh(); };
  return {
    title: "Comments",
    body: html`
${heading("Comments", articleId && link(`/admin/articles/${articleId}`, "Back to the article"))}
<nav class="tabs" aria-label="Filter">${TABS.map(([key, name]) => html`<a href="/admin/comments${search({ article_id: articleId, filter: key })}"${key === filter && html` aria-current="true"`}>${name}</a>`)}</nav>
${page.items.length === 0 ? empty("No comments here.") : html`<form data-form="purge">${list(page.items, (comment) => html`
<li><input type="checkbox" name="ids" value="${comment.id}" data-list aria-label="Select comment by ${comment.author}">
<div class="grow"><p><strong>${comment.author}</strong> <span class="muted">${comment.author_email} ${comment.author_ip}</span> on ${link(`/admin/comments?article_id=${comment.article_id}`, comment.article_title)} ${!comment.approved && badge("Waiting", true)}</p>
<div class="comment-body">${raw(comment.body_html)}</div>
<span class="row-actions">${time(comment.created_at)}
${comment.approved ? action("unapprove", "Hide as spam", { id: comment.id }) : action("approve", "Approve", { id: comment.id })}
${link(`/admin/comments/${comment.id}`, "Edit")}${action("remove", "Delete", { id: comment.id }, { danger: true })}</span></div></li>`)}
<button class="secondary">Delete selected</button></form>`}
${pager(page, "/admin/comments", query)}
${articleId && html`<h2>Reply</h2><form data-form="reply" class="narrow">${textarea("body", "Your reply", "", { rows: 5, required: true })}<button>Post reply</button></form>`}`,
    actions: {
      approve: act("approve"),
      unapprove: act("unapprove"),
      remove: async ({ dataset }) => { await api.delete(`/admin/comments/${dataset.id}`); await refresh(); },
    },
    submit: {
      purge: async ({ ids }) => {
        if (ids.length === 0 || !confirm(`Delete ${plural(ids.length, "comment")}?`)) return;
        await api.delete("/admin/comments/purge", { ids });
        await refresh();
      },
      reply: async (comment) => {
        await api.post(`/admin/articles/${articleId}/comments`, { comment });
        flash("Your reply was posted.");
        await refresh();
      },
    },
  };
};

export const edit = async ({ params: { id } }) => {
  const comment = await api.get(`/admin/comments/${id}`);
  return {
    title: "Edit comment",
    body: html`${heading("Edit comment")}
<form class="narrow" data-form="comment">
${input("author", "Name", comment.author, { required: true })}
${input("author_email", "Email", comment.author_email, { type: "email" })}
${input("author_url", "Website", comment.author_url)}
${textarea("body", "Comment", comment.body, { rows: 10, required: true })}
<div class="actions"><button>Save</button>${link(`/admin/comments?article_id=${comment.article_id}`, "Cancel")}</div>
</form>`,
    submit: {
      comment: async (fields) => {
        await api.patch(`/admin/comments/${id}`, { comment: fields });
        flash("The comment was updated.");
        await go(`/admin/comments?article_id=${comment.article_id}`);
      },
    },
  };
};
