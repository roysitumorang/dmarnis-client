// Templates that escape by default. Used by the server and by the admin.
//
//   html`<p title="${title}">${name}</p>`   title and name are escaped
//   raw(markup)                             inserted as it is; only for HTML the API made

class Markup {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);
export const raw = (text) => new Markup(String(text ?? ""));

const render = (value) => {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(render).join("");
  if (value === null || value === undefined || value === false || value === true) return "";
  return escape(value);
};

export const html = (strings, ...values) =>
  new Markup(strings.reduce((text, part, index) => text + render(values[index - 1]) + part));
