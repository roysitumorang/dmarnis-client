// Draws a public page from the API's description of it. The server uses this for
// visitors, and the admin uses it to preview drafts.
import { html, raw } from "./html.js";
import { formatDate, formatMonth } from "./dates.js";

export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

// state: { errors, submitted, preview } after someone sends the comment form.
export const renderDocument = (page, { cssUrl = "/_app/site.css", state = {} } = {}) => {
  const { site, section } = page;
  return String(html`<!DOCTYPE html>
<html lang="${site.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${head(page)}
<link rel="alternate" type="application/atom+xml" href="${section?.feed_url ?? "/feed/atom.xml"}">
<link rel="stylesheet" href="${cssUrl}">
</head>
<body>
<header class="masthead">
<a class="name" href="/">${site.title}</a>
${site.subtitle && html`<p>${site.subtitle}</p>`}
<nav aria-label="Sections">${site.sections.map((item) => html`<a href="${item.url}"${item.current && raw(' class="selected" aria-current="page"')}>${item.name}</a> `)}</nav>
</header>
<main>
${(views[page.type] ?? views.error)(page, state)}
</main>
<footer>
<form action="${site.search_url}" role="search">
<label for="q">Search</label>
<input id="q" type="search" name="q" value="${page.query}">
<button>Search</button>
</form>
${site.tags.length > 0 && html`<p>${tagLinks(site.tags, " ")}</p>`}
${site.months.length > 0 && html`<p>${site.months.map(({ year, month, url }) => html`<a href="${url}">${formatMonth(year, month, site)}</a> `)}</p>`}
</footer>
</body>
</html>`);
};

const head = ({ meta, site }) => {
  const title = meta.title && meta.title !== site.title ? `${meta.title} · ${site.title}` : site.title;
  if (meta.noindex) return html`<title>${title}</title>\n<meta name="robots" content="noindex">`;

  const tag = (attribute, name, content) => content && html`\n<meta ${raw(attribute)}="${name}" content="${content}">`;
  return html`<title>${title}</title>
<link rel="canonical" href="${meta.canonical_url}">${[
    tag("name", "description", meta.description),
    tag("property", "og:title", meta.title),
    tag("property", "og:type", meta.type),
    tag("property", "og:url", meta.canonical_url),
    tag("property", "og:site_name", site.title),
    tag("property", "og:description", meta.description),
    tag("property", "og:image", meta.image_url),
    tag("property", "article:published_time", meta.published_at),
    tag("name", "twitter:card", meta.image_url ? "summary_large_image" : "summary"),
  ]}`;
};

const tagLinks = (tags, separator) =>
  tags.map((tag, index) => html`${index > 0 && separator}<a href="${tag.url}" rel="tag">${tag.name}</a>`);

const byline = (article, site) => html`<time datetime="${article.published_at}">${article.published_at ? formatDate(article.published_at, site) : "Not published"}</time> by ${article.author}`;

const summaries = (articles, site, empty) => articles.length === 0 ? html`<p>${empty}</p>` : articles.map((article) => html`
<article class="summary">
<h2><a href="${article.url}">${article.title}</a></h2>
<p class="meta">${byline(article, site)}${article.comments_count > 0 && html` · <a href="${article.url}#comments">${plural(article.comments_count, "comment")}</a>`}</p>
${raw(article.content_html)}
${article.has_more && html`<p><a href="${article.url}">Read the rest<span class="hidden"> of ${article.title}</span></a></p>`}
</article>`);

const views = {
  list: ({ section, articles, site }) => html`
${!section.home && html`<h1>${section.name}</h1>`}
${summaries(articles, site, "Nothing has been published here yet.")}`,

  single: ({ article, site, notice }, state) => html`
<article>
<h1>${article.title}</h1>
<p class="meta">${byline(article, site)}</p>
${raw(article.content_html)}
${article.tags.length > 0 && html`<p class="meta">Tagged ${tagLinks(article.tags, ", ")}</p>`}
</article>
${comments(article, site, notice, state)}`,

  page: ({ article, pages }) => html`
<article>
<h1>${article.title}</h1>
${raw(article.content_html)}
</article>
${pages.length > 1 && html`<nav class="pages" aria-label="Pages in this section"><ul>${pages.map((page) => html`
<li><a href="${page.url}"${page.current && raw(' class="selected" aria-current="page"')}>${page.title}</a></li>`)}</ul></nav>`}`,

  archive: ({ year, month, articles, site }) => html`
<h1>${formatMonth(year, month, site)}</h1>
${summaries(articles, site, "Nothing was published this month.")}`,

  tag: ({ tags, articles, site }) => tags.length === 0
    ? html`<h1>Tags</h1><p>${site.tags.length > 0 ? tagLinks(site.tags, " ") : "No tags yet."}</p>`
    : html`<h1>Tagged ${tags.join(", ")}</h1>${summaries(articles, site, "No articles have this tag.")}`,

  search: ({ query, total, articles, previous_url, next_url, site }) => html`
<h1>Search</h1>
${query ? html`<p>${plural(total, "article")} matching “${query}”</p>${total > 0 && summaries(articles, site)}` : html`<p>Type something in the search box below.</p>`}
${(previous_url || next_url) && html`<p>${previous_url && html`<a href="${previous_url}">Newer results</a>`} ${next_url && html`<a href="${next_url}">Older results</a>`}</p>`}`,

  error: () => html`
<h1>This page doesn't exist</h1>
<p>It may have moved. Try the search box below, or go back to the <a href="/">front page</a>.</p>`,
};

const comments = (article, site, notice, { errors = [], submitted = {}, preview }) => {
  const all = preview ? [...article.comments, { ...preview, preview: true }] : article.comments;
  return html`
<section id="comments">
${all.length > 0 && html`<h2>${plural(all.length, "comment")}</h2>${all.map((comment) => html`
<div class="comment by-${comment.by}" id="comment-${comment.id ?? "preview"}">
<p class="meta"><strong>${comment.author_url ? html`<a href="${comment.author_url}" rel="nofollow ugc">${comment.author}</a>` : comment.author}</strong>${comment.preview ? " (preview, not posted yet)" : html` on ${formatDate(comment.created_at, site)}`}</p>
${raw(comment.body_html)}
</div>`)}`}
${notice === "comment_received" ? html`<p id="comment-message">Thanks for the comment! If it isn't shown yet, it's waiting for review.</p>`
    : article.accepts_comments ? commentForm(article, errors, submitted)
    : article.comments.length > 0 && html`<p>Comments are closed.</p>`}
</section>`;
};

const commentForm = (article, errors, submitted) => html`
<h2>Add a comment</h2>
<form id="comment-form" method="post" action="${article.url}/comments#comment-form">
${errors.length > 0 && html`<ul id="comment-errors" role="alert">${errors.map((error) => html`<li>${error}</li>`)}</ul>`}
<p><label for="author">Name</label><input id="author" name="author" autocomplete="name" maxlength="100" required value="${submitted.author}"></p>
<p><label for="author_email">Email (optional, never shown)</label><input id="author_email" name="author_email" type="email" autocomplete="email" value="${submitted.author_email}"></p>
<p><label for="author_url">Website (optional)</label><input id="author_url" name="author_url" autocomplete="url" value="${submitted.author_url}"></p>
<p><label for="body">Comment</label><textarea id="body" name="body" rows="8" required>
${submitted.body}</textarea></p>
<p><button>Post comment</button> <button name="preview" value="1">Preview</button></p>
</form>`;
