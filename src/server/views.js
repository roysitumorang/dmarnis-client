// Counts article views in memory and sends them to the API in batches, so
// counting never slows a page down. A crash loses at most a few seconds.
const EVERY = 5000;
const LIMIT = 10_000; // different articles waiting, which is also the API's limit per batch

const BOT = /bot\b|bot[/;)]|crawl|spider|slurp|preview|scan|monitor|headless|lighthouse|facebookexternalhit|whatsapp|curl|wget|python|java\/|okhttp|go-http|node|axios|https?:/i;

// Someone reading, as far as can be told: not a bot, not a browser loading ahead,
// and not an author who is logged in.
const isReader = ({ method, headers }) =>
  method === "GET" && headers["user-agent"]?.length > 20 && !BOT.test(headers["user-agent"]) &&
  !/prefetch|prerender/i.test(`${headers["sec-purpose"] ?? ""} ${headers.purpose ?? ""}`) &&
  !/(^|;\s*)session_id=/.test(headers.cookie ?? "");

export const createViewCounter = (send, { every = EVERY } = {}) => {
  let waiting = new Map();
  let sending = null;

  const add = (id, count) => {
    if (waiting.has(id) || waiting.size < LIMIT) waiting.set(id, (waiting.get(id) ?? 0) + count);
  };

  const flush = async () => {
    await sending;
    if (waiting.size === 0) return;
    const batch = waiting;
    waiting = new Map();
    sending = send(Object.fromEntries(batch)).catch((error) => {
      console.error(`Views not sent, trying again: ${error.message}`);
      for (const [id, count] of batch) add(id, count);
    });
    await sending;
    sending = null;
  };

  const timer = setInterval(flush, every);
  timer.unref();

  return {
    count: (request, page) => { if (page.article && !page.notice && isReader(request)) add(page.article.id, 1); },
    stop: () => { clearInterval(timer); return flush(); },
  };
};
