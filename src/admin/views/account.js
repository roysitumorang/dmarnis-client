import { api } from "../api.js";
import { flash, go } from "../main.js";
import { checkbox, input } from "../forms.js";
import { html, link } from "../ui.js";
import { state } from "../state.js";

export const login = async ({ query }) => ({
  title: "Log in",
  body: html`
<h1 tabindex="-1">Log in</h1>
<form data-form="login">
${input("login", "Login", "", { autocomplete: "username", autocapitalize: "none", required: true, autofocus: true })}
${input("password", "Password", "", { type: "password", autocomplete: "current-password", required: true })}
${checkbox("remember", "Keep me logged in for two weeks")}
<div class="actions"><button>Log in</button>${link("/account/password", "Forgot your password?")}</div>
</form>`,
  submit: {
    login: async (fields) => {
      state.session = await api.post("/session", fields);
      // Only ever go back to a page of this admin.
      await go(/^\/admin(\/|\?|$)/.test(query.next ?? "") ? query.next : "/admin", { replace: true });
    },
  },
});

export const password = async ({ query: { token } }) => token ? chooseNew(token) : askForLink();

const askForLink = () => ({
  title: "Reset your password",
  body: html`
<h1 tabindex="-1">Reset your password</h1>
<form data-form="ask">
${input("email", "Email address", "", { type: "email", autocomplete: "email", required: true, autofocus: true })}
<div class="actions"><button>Email me a link</button>${link("/account/login", "Back to log in")}</div>
</form>`,
  submit: {
    ask: async (fields) => {
      await api.post("/password", fields);
      flash("If that address has an account, a reset link is on its way.");
      await go("/account/login");
    },
  },
});

const chooseNew = (token) => ({
  title: "Choose a new password",
  body: html`
<h1 tabindex="-1">Choose a new password</h1>
<form data-form="change">
${input("password", "New password", "", { type: "password", autocomplete: "new-password", minlength: 8, required: true, hint: "At least 8 characters." })}
${input("password_confirmation", "Type it again", "", { type: "password", autocomplete: "new-password", required: true })}
<div class="actions"><button>Change password</button>${link("/account/password", "Ask for a new link")}</div>
</form>`,
  submit: {
    change: async (fields) => {
      await api.patch("/password", { token, ...fields });
      flash("Your password was changed. Log in with the new one.");
      await go("/account/login", { replace: true });
    },
  },
});
