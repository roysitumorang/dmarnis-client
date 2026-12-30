import { api } from "../api.js";
import { flash, go, refresh } from "../main.js";
import { input, select } from "../forms.js";
import { action, badge, buttonLink, heading, html, link, list } from "../ui.js";
import { loadOptions, state } from "../state.js";

export const index = async () => {
  const users = await api.get("/admin/users");
  const act = (method, suffix = "") => async ({ dataset }) => { await api[method](`/admin/users/${dataset.id}${suffix}`); await refresh(); };
  return {
    title: "Users",
    body: html`${heading("Users", buttonLink("/admin/users/new", "New user"))}
${list(users, (user) => html`
<li><div class="grow">${user.can_edit ? link(`/admin/users/${user.id}`, user.login) : user.login} <span class="muted">${user.email}</span>
${user.global_admin ? badge("Global administrator") : user.site_admin && badge("Administrator")} ${!user.enabled && badge("Disabled", true)}</div>
${!user.current && !user.global_admin && html`<span class="row-actions">
${action("toggle", user.site_admin ? "Remove administrator" : "Make administrator", { id: user.id })}
${user.can_edit && (user.enabled ? action("disable", "Disable", { id: user.id }, { danger: true }) : action("enable", "Enable", { id: user.id }))}</span>`}</li>`)}`,
    actions: { toggle: act("post", "/toggle_admin"), enable: act("post", "/enable"), disable: act("delete") },
  };
};

export const edit = async ({ params: { id } }) => {
  const [{ filters }, user] = await Promise.all([loadOptions(), id ? api.get(`/admin/users/${id}`) : {}]);
  return {
    title: id ? user.login : "New user",
    body: html`${heading(!id ? "New user" : user.current ? "Your profile" : user.login)}
<form class="narrow" data-form="user">
${input("login", "Login", user.login, { required: true, autocapitalize: "none", autocomplete: "off" })}
${input("email", "Email", user.email, { type: "email", required: true, autocomplete: "off" })}
${select("filter", "Usual text format", user.filter ?? state.session.user.filter, filters)}
${input("password", id ? "New password" : "Password", "", { type: "password", autocomplete: "new-password", minlength: 8, required: !id, hint: id ? "Leave blank to keep the current one." : "At least 8 characters." })}
${input("password_confirmation", "Type it again", "", { type: "password", autocomplete: "new-password", required: !id })}
<div class="actions"><button>Save</button></div>
</form>`,
    submit: {
      user: async (fields) => {
        const saved = id ? await api.patch(`/admin/users/${id}`, { user: fields }) : await api.post("/admin/users", { user: fields });
        if (saved.current) state.session = null; // shown in the header, so fetch it again
        flash(id ? "Profile updated." : `${saved.login} can now log in.`);
        await (id ? refresh() : go("/admin/users"));
      },
    },
  };
};
