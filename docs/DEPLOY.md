# Deployment

The frontend is a static directory. One origin (`https://api.berryuiki.com`)
serves the pages and forwards the API prefixes to the gateway process. No
build step runs on the server.

## What the reverse proxy must do

| Request | Action |
| --- | --- |
| `/health`, `/v1/*`, `/api/*`, `/admin/api/*` | Proxy to the gateway (same path, streaming enabled, long read timeout for `/v1/*`) |
| `/` | `index.html` |
| `/console/`, `/admin/` | `console/index.html`, `admin/index.html` (trailing slash) |
| `/assets/*` | Static files, long cache (they carry no content hash, so revalidate on deploy) |
| anything else | 404 |

`/console` and `/admin` without a trailing slash redirect to the slash form.
The pages themselves use hash routing (`/console/#/keys`, `/admin/#/accounts/1`),
so no SPA fallback rewrite is needed.

The pages set their own Content-Security-Policy through a `<meta>` tag:
same-origin scripts, styles and fonts; images from self and `data:`; network
calls to self plus `https://challenges.cloudflare.com` (reserved for Turnstile
verification). Keep that meta tag when editing the HTML; it is the policy the
UI was built against. A server-level header may add `frame-ancestors 'none'`,
`X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.

## Caddy (example)

```caddyfile
api.berryuiki.com {
    encode zstd gzip
    root * /srv/berryuiki-api-web

    @api path /health /v1/* /api/* /admin/api/*
    handle @api {
        reverse_proxy 127.0.0.1:3000 {
            flush_interval -1
        }
    }

    handle /console {
        redir /console/ 308
    }
    handle /admin {
        redir /admin/ 308
    }
    handle /console/* {
        rewrite * /console/index.html
        file_server
    }
    handle /admin/* {
        rewrite * /admin/index.html
        file_server
    }

    handle {
        file_server
        try_files {path} {path}/index.html
    }

    header {
        X-Content-Type-Options nosniff
        Referrer-Policy strict-origin-when-cross-origin
        -Server
    }
}
```

`flush_interval -1` keeps streamed `/v1/*` responses unbuffered.

## nginx (example)

```nginx
server {
    listen 443 ssl http2;
    server_name api.berryuiki.com;
    root /srv/berryuiki-api-web;

    location ~ ^/(health$|v1/|api/|admin/api/) {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 300s;
    }

    location = /console { return 308 /console/; }
    location = /admin   { return 308 /admin/; }
    location /console/ { try_files $uri /console/index.html; }
    location /admin/   { try_files $uri /admin/index.html; }

    location /assets/ {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
```

## Updating the site

Upload the repository contents (everything except `.git/`, `scripts/` and
`docs/` may be omitted from the web root if you prefer) to the server's static
directory. The files are served as-is; there is nothing to compile.

Because `/assets/*.js` and `*.css` names do not contain a content hash, send
`Cache-Control: no-cache` (revalidate) for them so a deploy is visible
immediately.

## Local preview

```bash
npm run dev
```

serves the static site on `http://localhost:4188` with a built-in mock API
(fictional accounts, prices and keys) for every screen. To preview against a
real gateway instead:

```bash
API_ORIGIN=http://127.0.0.1:3000 npm run dev
```

`PORT` changes the preview port. The mock is for local review only and is not
part of the deployed site.

## Before going live

- Point the gateway at the same origin as the pages, or configure the gateway
  to accept the site origin for credentialed requests if it runs elsewhere.
- Set the gateway's session cookie domain / web origin to `api.berryuiki.com`
  if cookie sessions are used; the UI also supports bearer tokens in
  `localStorage`.
- TLS must be enabled: `localStorage` sessions, clipboard access and Turnstile
  all expect a secure context.
- Confirm `GET /api/public/config` returns `registration_enabled: false` if the
  gateway is personal-only; the console then hides the registration tab.
- Confirm `GET /api/user/deposit/config` reports `enabled: false` until a
  crypto payment provider is connected; the deposits pages show the shell
  state in that case.
