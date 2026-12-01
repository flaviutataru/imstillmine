# Hosting the static site (no server access needed)

The site in `site/` is plain HTML, CSS and JavaScript. It needs **no build step** and **no
database**. It talks to the detection API only over `fetch` (see `site/config.js`); everything
else — the live-selfie face comparison, the walkthrough, the evidence report — runs in the
browser. You can therefore host it on almost any static host.

**Two things every host must get right:**

1. **HTTPS.** Tool 2 computes a SHA-256 of the file with `crypto.subtle`, which browsers expose
   only in a secure context. On plain HTTP (except `localhost`) that tool degrades. All the hosts
   below serve HTTPS by default.
2. **The security headers**, above all the `Content-Security-Policy`. `index.html` already carries
   a `<meta>` CSP and `<meta name="referrer" content="no-referrer">`, so the site is protected even
   on a host that sends no headers. But `frame-ancestors`, HSTS and `Permissions-Policy` can only
   come from real HTTP headers, so set them when you can. `deploy/make-static-zip.sh` writes a
   `_headers` file (Netlify / Cloudflare Pages) and a `.htaccess` (Apache / shared hosting) that
   carry all of them.

## Quick start

```sh
# From the repository root. The API defaults to https://imstillmine.com (register your origin first,
# see "Pointing at the API" below); --api-base <origin> picks another one, --same-origin uses your own /api/.
deploy/make-static-zip.sh --out imstillmine-site.zip
```

The zip contains the whole `site/` folder plus `_headers` and `.htaccess`. `lib/ort/` (12 MB, only
for the optional ArcFace engine, which is off) is left out unless you pass `--with-ort`. Upload the
contents, **not** the `site/` folder itself, so that `index.html` sits at the web root (or at the
root of the subfolder you serve it from — all asset paths are relative).

## Per-host notes

### Netlify / Cloudflare Pages
Drag-and-drop the unzipped folder, or connect the repo with publish directory `site/` and no build
command. The `_headers` file is read automatically and sets the CSP, HSTS, `X-Frame-Options`,
`Referrer-Policy`, `Cross-Origin-Opener-Policy` and `Permissions-Policy`.

### Apache / shared hosting (o2switch, OVH mutualisé, cPanel…)
Upload the contents into the web root (or a subfolder). The `.htaccess` sets the same headers; it
needs `mod_headers`, and `AllowOverride FileInfo` (or `All`) must be enabled for the folder. It also
redirects HTTP to HTTPS when `mod_rewrite` is available. `.mjs` and `.wasm` get the right MIME types.

### GitHub Pages
GitHub Pages ignores `_headers` and `.htaccess` and sends no custom headers, so you rely on the
`<meta>` CSP in `index.html` (no `frame-ancestors`, no HSTS). Acceptable for a mirror, but prefer a
host that sends headers. Put the files on the `gh-pages` branch root, or in `/docs` on `main`.

### A subfolder of a site you already run
Use `install.sh --path /aide` instead (see the repository README). It copies the files, writes
`config.js`, drops an `.htaccess`, and prints the nginx `location` block to add. It touches nothing
else on your server: no package, no existing config, no reload.

## Pointing at the API

`config.js` sets `window.IMSM_API_BASE`:

- `''` (the repository's value) — same origin: the page calls `/api/v1/...` on the host that serves
  it. That is how imstillmine.com itself runs (site and API on one server). A copy would have to
  provide that API itself (it is the private detector repository): `make-static-zip.sh --same-origin`.
- `'https://imstillmine.com'` — our API (under `/api/v1/` on the same origin as our site), the
  default of `make-static-zip.sh` and `install.sh`. It answers only origins **registered with us and
  approved** (CORS): register yours on <https://imstillmine.com/#webmaster> first; see the README
  section "For webmasters". The scripts write it into `config.js` and into the `connect-src` of the
  `<meta>` CSP, `_headers` and `.htaccess`, so the browser is allowed to reach it.

## What a mirror must not change

- Keep `IMSM_HEATMAPS = false`. The detailed beta heat maps would help someone tune fakes.
- Turn on the footer line "Based on the free I'm Still Mine project": in `site/config.js` set
  `showMirrorNotice: true` (the repository has `false`, because that file is imstillmine.com's own).
  `install.sh` and `make-static-zip.sh` do it for you.
- Do not add analytics, pixels or tracking scripts: the CSP forbids third-party connections, and
  the whole project promises no audience measurement.
