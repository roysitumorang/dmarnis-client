// Dates are UTC in the API and shown in the site's language and time zone.
//
// Formatters are slow to make and hold a lot of memory, so each kind is made once.
// The number of kinds is small: one per site language, time zone and style.
const formatters = new Map();

const formatter = (lang, options) => {
  const key = JSON.stringify([lang, options]);
  let found = formatters.get(key);
  if (!found) {
    try {
      found = new Intl.DateTimeFormat(lang || "en", options);
    } catch {
      found = new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" });
    }
    if (formatters.size >= 200) formatters.clear();
    formatters.set(key, found);
  }
  return found;
};

export const formatDate = (iso, site) =>
  formatter(site.lang, { dateStyle: "long", timeZone: site.timezone }).format(new Date(iso));

export const formatMonth = (year, month, site) =>
  formatter(site.lang, { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));

export const formatDateTime = (iso, timezone) =>
  formatter(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(iso));
