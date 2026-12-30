import { html, raw } from "/_app/shared/html.js";

// attributes: { required: true, rows: 4 } => required rows="4"
const attributes = (values) => Object.entries(values)
  .filter(([, value]) => value !== undefined && value !== null && value !== false)
  .map(([name, value]) => value === true ? html` ${name}` : html` ${name}="${value}"`);

const field = (name, label, hint, control) => html`
<div class="field"><label for="f-${name}">${label}</label>${control({ id: `f-${name}`, name, "aria-describedby": hint && `h-${name}` })}${hint && html`<small id="h-${name}">${hint}</small>`}</div>`;

export const input = (name, label, value, { hint, ...rest } = {}) =>
  field(name, label, hint, (base) => html`<input${attributes({ type: "text", ...base, value: value ?? "", ...rest })}>`);

export const textarea = (name, label, value, { hint, ...rest } = {}) =>
  field(name, label, hint, (base) => html`<textarea${attributes({ ...base, ...rest })}>\n${value}</textarea>`);

export const options = (choices, chosen) => choices.map((choice) => {
  const { value, label } = typeof choice === "object" ? choice : { value: choice, label: choice };
  return html`<option value="${String(value)}"${String(value) === String(chosen ?? "") && raw(" selected")}>${label}</option>`;
});

export const select = (name, label, value, choices, { hint, ...rest } = {}) =>
  field(name, label, hint, (base) => html`<select${attributes({ ...base, ...rest })}>${options(choices, value)}</select>`);

export const checkbox = (name, label, checked, { value } = {}) =>
  html`<label class="check"><input type="checkbox" name="${name}"${value !== undefined && html` value="${value}" data-list`}${checked && raw(" checked")}> ${label}</label>`;

// Reads a form with real types: numbers, booleans, and lists for data-list boxes.
export const values = (form) => {
  const result = {};
  for (const control of form.elements) {
    const { name, type } = control;
    if (!name || type === "submit" || type === "file") continue;
    if ("list" in control.dataset) {
      result[name] ??= [];
      if (control.checked) result[name].push(control.value);
    } else if (type === "checkbox") result[name] = control.checked;
    else if (type === "number" || "number" in control.dataset) result[name] = control.value === "" ? null : Number(control.value);
    else result[name] = control.value;
  }
  return result;
};

export const fill = (form, fields) => {
  for (const control of form.elements) {
    if (!(control.name in fields)) continue;
    const value = fields[control.name];
    if ("list" in control.dataset) control.checked = (value ?? []).includes(control.value);
    else control.value = value ?? "";
  }
};

export const showErrors = (form, fields) => {
  for (const control of form.elements) {
    if (control.name in fields) control.setAttribute("aria-invalid", "true");
    else control.removeAttribute("aria-invalid");
  }
  form.querySelector("[aria-invalid=true]")?.focus();
};

export const COMMENT_AGES = [
  { value: -1, label: "Never allow comments" }, { value: 0, label: "Always allow comments" }, { value: 1, label: "Close after 1 day" },
  { value: 7, label: "Close after 1 week" }, { value: 30, label: "Close after 30 days" }, { value: 90, label: "Close after 90 days" },
];

export const commentAges = (current) => COMMENT_AGES.some(({ value }) => value === current)
  ? COMMENT_AGES : [...COMMENT_AGES, { value: current, label: `Close after ${current} days` }];
