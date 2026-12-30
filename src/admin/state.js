// What every view may need: who is logged in, and the choices forms offer.
import { api } from "./api.js";

export const state = { session: null, options: null };

export const loadOptions = async () => (state.options ??= await api.get("/admin/options"));
export const forgetOptions = () => { state.options = null; };
