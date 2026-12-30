import { api, query as search } from "../api.js";
import { flash, go } from "../main.js";
import { input, options } from "../forms.js";
import { plural } from "/_app/shared/page.js";
import { action, buttonLink, empty, heading, html, link, pager, size, thumbnail } from "../ui.js";

const KINDS = [{ value: "", label: "All types" }, { value: "image", label: "Images" }, { value: "movie", label: "Video" }, { value: "audio", label: "Audio" }, { value: "pdf", label: "PDF" }, { value: "other", label: "Other" }];

export const index = async ({ query }) => {
  const page = await api.get(`/admin/assets${search(query)}`);
  return {
    title: "Assets",
    body: html`${heading("Assets", buttonLink("/admin/assets/new", "Upload files"))}
<form class="filters" data-form="find"><input type="search" name="q" value="${query.q}" placeholder="Title, file name or tag" aria-label="Search">
<select name="kind" aria-label="Type">${options(KINDS, query.kind)}</select><button>Find</button></form>
${page.items.length === 0 ? empty("No files here.") : html`<ul class="grid">${page.items.map((asset) => html`
<li><a class="thumb" href="${asset.url}" target="_blank" rel="noopener" aria-label="Open ${asset.title}">${thumbnail(asset)}</a>${link(`/admin/assets/${asset.id}`, asset.title)}<span class="muted">${size(asset.byte_size)}</span></li>`)}</ul>`}
${pager(page, "/admin/assets", query)}`,
    submit: { find: (fields) => go(`/admin/assets${search(fields)}`) },
  };
};

export const upload = async () => ({
  title: "Upload files",
  body: html`${heading("Upload files")}
<form class="narrow" data-form="upload">
<div class="field"><label for="files">Files</label><input id="files" type="file" multiple required><small>Up to 30 MB each.</small></div>
${input("title", "Title", "", { hint: "Used when you upload a single file." })}
${input("tag_list", "Tags", "", { hint: "Separate tags with commas." })}
<div class="actions"><button>Upload</button></div><p class="muted" id="progress" role="status"></p>
</form>`,
  submit: {
    upload: async ({ title, tag_list: tags }, form) => {
      const picker = form.querySelector("#files");
      const files = [...picker.files];
      for (const [index, file] of files.entries()) {
        form.querySelector("#progress").textContent = `Uploading ${index + 1} of ${files.length}…`;
        const data = new FormData();
        data.set("file", file);
        data.set("tag_list", tags);
        if (files.length === 1) data.set("title", title);
        try {
          await api.post("/admin/assets", data);
        } catch (error) {
          // Keep only what still has to be sent, so trying again uploads nothing twice.
          const rest = new DataTransfer();
          files.slice(index).forEach((left) => rest.items.add(left));
          picker.files = rest.files;
          form.querySelector("#progress").textContent = "";
          error.message = `${file.name}: ${error.message}`;
          throw error;
        }
      }
      flash(`${plural(files.length, "file")} uploaded.`);
      await go("/admin/assets");
    },
  },
});

export const edit = async ({ params: { id } }) => {
  const asset = await api.get(`/admin/assets/${id}`);
  return {
    title: asset.title,
    body: html`${heading(asset.title, asset.can_remove && action("remove", "Delete", {}, { danger: true, confirm: "Delete this file?" }))}
<p class="asset-line">${thumbnail(asset)}</p>
<form class="narrow" data-form="asset">
${input("title", "Title", asset.title)}
${input("tag_list", "Tags", asset.tag_list, { hint: "Separate tags with commas." })}
<div class="field"><label for="address">Address to use in articles</label><input id="address" readonly value="${asset.url}"></div>
<div class="actions"><button>Save</button></div>
</form>`,
    actions: { remove: async () => { await api.delete(`/admin/assets/${id}`); flash("The file was deleted."); await go("/admin/assets"); } },
    submit: { asset: async (fields) => { await api.patch(`/admin/assets/${id}`, { asset: fields }); flash("The file was updated."); await go("/admin/assets"); } },
  };
};
