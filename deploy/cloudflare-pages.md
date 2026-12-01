# Deploy on Cloudflare Pages or Netlify — zero build, from your phone

This site is pure static files (HTML, CSS, JavaScript). **There is no build step.** You do not
need a computer, a terminal or Node.js: you can do the whole thing from a phone browser, in a few
minutes, for free.

The files to publish live in the `site/` folder of this repository. The security headers travel with
them: `site/_headers` (read by Cloudflare Pages and Netlify) is created for you — see
["If the security headers are missing"](#if-the-security-headers-are-missing) below if your copy of
the repo does not have it yet.

---

## A. Cloudflare Pages (recommended, free, phone-friendly)

You need a free Cloudflare account and a GitHub (or GitLab) account that holds a copy of this repo.

1. **Fork the repo** (once): open the project on GitHub in your phone browser and tap **Fork**. This
   puts a copy under your own account.
2. Go to **dash.cloudflare.com** and sign in (or create a free account).
3. In the left menu tap **Workers & Pages**, then **Create**, then the **Pages** tab, then
   **Connect to Git**.
4. Authorise Cloudflare to see your GitHub, and **pick your fork** of this repo.
5. On the "Set up builds and deployments" screen, fill it in **exactly** like this:
   - **Framework preset:** `None`
   - **Build command:** *leave empty* (no build)
   - **Build output directory:** `site`
   - Production branch: `main` (or whatever your fork's default branch is)
6. Tap **Save and Deploy**. After a minute you get a URL like `your-project.pages.dev`. Open it: the
   site is live over HTTPS.
7. **(Optional) your own domain:** in the project, tap **Custom domains → Set up a custom domain**,
   type your domain and follow the DNS step. Cloudflare issues the certificate for you.

Every time you push to your fork, Cloudflare rebuilds (copies) automatically. There is nothing to
compile.

### Point it at the API

By default `site/config.js` has `IMSM_API_BASE = ''`, which means "call the API on this same site".
That is right for imstillmine.com itself (site and API on one server), but a static host has no API,
so point your copy at ours, `https://imstillmine.com` (the API lives under `/api/v1/` there):

- **First, register your origin.** Our API only answers sites whose origin is **registered with us
  and approved**. Open <https://imstillmine.com/#webmaster> ("Host a copy") and register your
  `.pages.dev` or custom-domain origin (for example `https://your-project.pages.dev`). Until we
  approve it, the checks on your copy show "service unavailable".
- Then, before you deploy, edit `site/config.js` in your fork (GitHub lets you edit a file in the
  browser) and set:
  ```js
  window.IMSM_API_BASE = 'https://imstillmine.com';
  ```
  and `showMirrorNotice: true`. Then change `connect-src 'self'` to
  `connect-src 'self' https://imstillmine.com` in the `<meta http-equiv="Content-Security-Policy">`
  tag of `site/index.html`, **and** in the `Content-Security-Policy:` line of `site/_headers`.
  (`deploy/make-static-zip.sh` does all of this at once if you prefer to run it on a computer: its
  default `--api-base` is `https://imstillmine.com`.)

---

## B. Netlify (also free, also no build)

### Drag-and-drop (no Git, fastest)

1. On a computer, download this repo as a ZIP and unzip it, or run
   `deploy/make-static-zip.sh` (API `https://imstillmine.com` by default) to get a ready folder.
2. Go to **app.netlify.com**, sign in, open the **Sites** tab.
3. Drag the **contents of the `site/` folder** (so `index.html` is at the top level — not the
   `site/` folder itself) onto the "Drag and drop your site output folder here" box.
4. The site is live on a `*.netlify.app` URL over HTTPS. The `_headers` file is applied
   automatically.

### Connect the repo (auto-deploy on push)

1. **New site from Git → GitHub**, pick your fork.
2. Build settings:
   - **Build command:** *leave empty*
   - **Publish directory:** `site`
3. **Deploy site.** Done. Pushes redeploy automatically.

Point it at the API the same way as for Cloudflare Pages (above).

---

## What the host must get right (both do, by default)

- **HTTPS.** Tool 2 hashes the file with `crypto.subtle`, which browsers only expose on a secure
  origin. Both hosts serve HTTPS automatically.
- **The security headers.** `site/_headers` carries the Content-Security-Policy, HSTS,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy` and the
  `Permissions-Policy`. `index.html` also carries a `<meta>` CSP as a fallback, so the site is still
  protected if a host ever drops the file.
- **No tracking.** Do not add analytics or third-party scripts: the CSP forbids third-party
  connections, and the project promises no audience measurement.

## What a mirror must not change

- Keep `IMSM_HEATMAPS = false` (detailed beta heat maps would help someone tune fakes).
- Turn on the footer line "Based on the free I'm Still Mine project": in `site/config.js` set
  `showMirrorNotice: true` (the repository has `false`, because that file is imstillmine.com's own).
  `install.sh` and `make-static-zip.sh` do it for you.

## If the security headers are missing

If your copy of the repository has no `site/_headers` file, run, on a computer, from the repo root:

```sh
deploy/make-static-zip.sh            # API https://imstillmine.com by default
```

It produces a zip whose top level already contains `_headers` (for Cloudflare Pages / Netlify) and
`.htaccess` (for Apache), both carrying the headers above. Unzip it and use its contents as your
publish folder, or copy the generated `_headers` into `site/`. You can also create `site/_headers`
by hand with the header lines shown in `deploy/static-hosting.md`.

See `deploy/static-hosting.md` for GitHub Pages, Apache / shared hosting (o2switch, OVH, cPanel) and
other hosts.
