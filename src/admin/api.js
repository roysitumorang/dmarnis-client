export class ApiError extends Error {
  constructor(status, { error, fields } = {}) {
    super(error ?? "Something went wrong. Try again in a moment.");
    this.status = status;
    this.fields = fields ?? {};
  }
}

const send = async (method, path, body, options = {}) => {
  const form = body instanceof FormData;
  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method, ...options, credentials: "same-origin",
      headers: { "X-Dmarnis-Client": "1", ...(body !== undefined && !form && { "Content-Type": "application/json" }) },
      body: body === undefined || form ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(0, { error: "The server can't be reached. Check your connection." });
  }
  const data = response.headers.get("content-type")?.includes("json") ? await response.json() : null;
  if (!response.ok) throw new ApiError(response.status, data ?? {});
  return data;
};

export const query = (values) => {
  const search = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return search.size > 0 ? `?${search}` : "";
};

export const api = {
  get: (path) => send("GET", path),
  post: (path, body, options) => send("POST", path, body, options),
  put: (path, body, options) => send("PUT", path, body, options),
  patch: (path, body) => send("PATCH", path, body),
  delete: (path, body) => send("DELETE", path, body),
};
