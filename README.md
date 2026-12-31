# dmarnis-client

The public site and the admin for [Dmarnis](https://github.com/roysitumorang/dmarnis), in vanilla JavaScript. No framework, no build step, no dependencies.

- **Public pages** are sent as finished HTML with no scripts at all, so search engines, link previews and slow phones get everything at once. Comments are plain forms.
- **The admin** at `/admin` is an app of ES modules that talks to the API.

## Run it

Needs Node 20 or newer and a running Dmarnis API.

```sh
API_URL=http://127.0.0.1:3000 npm start
```

Open http://localhost:4000. `npm run dev` restarts on changes, and `npm test` runs the tests.

| Variable | Meaning |
| --- | --- |
| `API_URL` | Where the API is, `http://127.0.0.1:3000` by default |
| `PORT`, `HOST` | Where to listen, `4000` on all addresses by default |
| `TRUST_PROXY` | Set to `1` when a proxy such as nginx or Caddy sits in front, and only then. It must set `X-Forwarded-For`, `X-Forwarded-Host` and `X-Forwarded-Proto` itself |
| `PUBLIC_SCRIPT_SRC` | Lets public pages run scripts, for example `https://plausible.io`. Off by default, because a script in an article runs with the rights of any author who is logged in |

## In production

Visitors reach this server, usually through a proxy that handles HTTPS. This server reaches the API. **Keep the API itself private**, because it believes the forwarding headers it gets.

    visitor → HTTPS proxy → dmarnis-client → Dmarnis API

The server counts article views and sends them to the API every five seconds. It sets no cookies, stores no addresses, and leaves out known bots and anyone logged in.

Everything shares one domain, so the login cookie needs no cross-site access. `/api`, feeds, `sitemap.xml`, `robots.txt` and uploads are passed through. `/up` answers health checks.

## Where things are

| Part | Where |
| --- | --- |
| How public pages look | `src/shared/page.js`, `src/styles/site.css` |
| Templates that escape by default | `src/shared/html.js` |
| Server, API calls and pass-through | `src/server` |
| Admin router and events | `src/admin/main.js` |
| One file per admin area | `src/admin/views` |

## Licence

See [LICENSE](LICENSE).
