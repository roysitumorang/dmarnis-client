// Keeps a copy of the article form on the server while someone is writing. Each
// open form has its own copy, so two tabs never overwrite each other.
import { api } from "./api.js";
import { fill, values } from "./forms.js";

const DELAY = 2000;
const RETRY = 15000;
const KEEPALIVE_LIMIT = 60000; // browsers cap requests that outlive the page at 64 KB

const newId = () => {
  // UUID v7: the time first, then random bits.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let now = Date.now();
  for (let index = 5; index >= 0; index--) { bytes[index] = now % 256; now = Math.floor(now / 256); }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
};

export const autosave = ({ form, articleId, status }) => {
  const read = () => JSON.stringify(values(form));
  let id = newId();
  let original = read(); // what the article itself holds
  let kept = original; // what the server has a copy of
  let timer, request;
  let paused = false;

  const save = async (keepalive = false) => {
    clearTimeout(timer);
    const now = read();
    if (paused || now === kept) return;
    request?.abort();
    request = new AbortController();
    try {
      await api.put(`/admin/autosaves/${id}`, { article_id: articleId, article: JSON.parse(now) }, { keepalive, signal: request.signal });
      kept = now;
      status.textContent = `Unsaved copy kept at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
    } catch (error) {
      if (error.name === "AbortError") return;
      status.textContent = "Couldn't keep a copy of your changes. Save the article before closing this tab.";
      timer = setTimeout(save, RETRY);
    }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(save, DELAY); };
  const hidden = () => { if (document.visibilityState === "hidden") save(new Blob([read()]).size < KEEPALIVE_LIMIT); };

  form.addEventListener("input", later);
  document.addEventListener("visibilitychange", hidden);

  return {
    get id() { return id; },
    dirty: () => !paused && read() !== original,
    adopt: (copy) => { id = copy.id; fill(form, copy.fields); kept = read(); },
    pause: () => { paused = true; clearTimeout(timer); request?.abort(); },
    resume: () => { paused = false; later(); },
    stop: () => { paused = true; clearTimeout(timer); document.removeEventListener("visibilitychange", hidden); },
  };
};
