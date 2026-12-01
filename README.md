# I’m Still Mine

*Your body. Your images. Your choice.*

I’m Still Mine is a free, non-profit project for anyone who is thinking about selling intimate content online, or who finds fake or stolen intimate images of themselves. Most of them are women, but men are victims too.

- **Before they start:** an anonymous, non-judgemental walkthrough. It covers what stays online, real earnings, life afterwards, and a private check for pressure or coercion. It points to free support.
- **When they find an image:** they compare it with their own live selfie (on their device), ask our server whether it shows signs of manipulation, and get an evidence report.
- **Free psychological and psychiatric support** from volunteer professionals: a request goes by email to one verified volunteer in the person's city (or to our coordinator if there is none yet), and our server keeps no copy.
- **Donations go to associations, never to us.** The site links to their own donation pages, in random order.

This repository is public so that anyone can read exactly what the website does with their data. **You are free to build your own site from it, even with advertising**: the more places this message reaches, the better. We only ask that you keep the commitments below, and that you don't call your site I’m Still Mine.

## What we will never do
These commitments are why the project exists. A copy of this code that breaks any of them is **not** I’m Still Mine.

1. We never build a face database of people who did not sign up themselves.
2. We never try to identify anyone in the images we check. The server reads how the file was made, never who is in it.
3. Your selfie and face template never leave your device. Face comparison runs in your browser.
4. We never store images. Only the suspect image is sent to our server, in shuffled pieces; it is never written to disk and is released from memory as soon as we answer.
5. Nothing is reported automatically. A human reviews every report, and only the woman herself (or someone she authorises) can request a legal removal.
6. No advertising, no tracking, no analytics, and no donations to us. The site links to independent associations instead.
7. We never use platform data beyond what the platform has explicitly authorised in writing.

## Repository layout
| Folder | What it is |
|---|---|
| `site/` | The website in 20 languages: the walkthrough, the homepage figures with their sources, "check my photos", face comparison with a live selfie (in the browser, with tips on light and distance), and the client for our detection API (`site/api.js`) |
| `coming-soon/` | The one-page "coming soon" site, in 20 languages |
| `docs/` | Reference Nginx configuration and the public API contract (`API.md`) |

### Why the fake detector is not here
The code that detects fake or manipulated images is **deliberately private**. If it were public, anyone making deepfakes could study it and learn exactly how to get past it. It runs only on our server, behind strict limits (see `docs/API.md`), and answers with a simple verdict, never with detailed scores. Platforms that want to run checks themselves can ask us for access. What is public here only helps a visitor take a usable selfie and find a face in an image; nothing in this repository says how a fake is told from a real photo.

## Status (November 2026)
This is a **first version**.
- The detector only reads provenance markers in the file (AI-generator settings and labels, face-editing apps). It does not analyse pixels yet, so an image without markers can still be a deepfake; most images shared online have lost these markers. A pixel-level check will only be added once it is calibrated on real photos without false alarms.
- The PRNU (camera fingerprint) tool is not available yet.
- The selfie tips (light, distance, sharpness) use thresholds from ordinary photographic practice. They have not been calibrated on a range of real phones yet: they are advice, never a verdict.
- The figures on the homepage are listed with their sources and limits in the site's "Who we are" page. Nobody has measured how many people regret selling adult content online, and the site says so.
- The InsightFace/ArcFace engine supported by `site/moteurs.js` is **not included**, because its weights are licensed for non-commercial research only. The site uses face-api (MIT).

## Pour les webmasters / For webmasters
*En bref : vous pouvez héberger une copie (un « miroir ») de ce site. Enregistrez d'abord l'origine de votre site sur <https://imstillmine.com/#webmaster> ; une fois approuvée, votre copie utilise notre API sur `https://imstillmine.com`. La détection reste sur notre serveur.*

**What a mirror is.** A mirror is a copy of the public `site/` folder served from your own domain, subdomain or subfolder (for example `https://help.example.org/` or `https://example.org/aide/`). The pages, the walkthrough and the face comparison run entirely in your visitors' browsers. Only the image check ("check my photos") asks our server, through its public API.

**Where the API is.** imstillmine.com serves its site and its API from the same server and the same origin: `https://imstillmine.com`, with the API under `/api/v1/`. There is no separate API host. A mirror therefore calls `https://imstillmine.com/api/v1/...` from another origin, which the browser only allows if our API answers CORS for that origin.

**1. Register your origin first.** Our API only answers origins that are **registered with us and approved**. Open <https://imstillmine.com/#webmaster> ("Host a copy") and send the origin of your site (`https://` + host, plus `:port` if any, no path: `https://example.org` also covers `https://example.org/aide/`), a contact address and a word about your project. We check it and reply by email. Until it is approved, the checks on your copy answer "service unavailable"; everything else on the page works.

**2. Install it.** All three ways default to the API `https://imstillmine.com`, write `config.js`, and set the Content-Security-Policy to `connect-src 'self' https://imstillmine.com` (both the `<meta>` tag in `index.html` and the HTTP headers they write):
- **Whole server** (Ubuntu / Debian, installs nginx and a Let's Encrypt certificate):
  `sudo ./install.sh --domain help.example.org --email you@example.org [--www]`
- **Subfolder of a site you already run** (nginx or Apache; touches nothing else on the server):
  `./install.sh --path /aide [--docroot /var/www/html]`, then add the nginx `location` block it prints (Apache uses the `.htaccess` it writes).
- **Static zip** for Netlify, Cloudflare Pages or shared hosting (no server access needed):
  `deploy/make-static-zip.sh --out imstillmine-site.zip`, then upload the contents. See `deploy/static-hosting.md` and `deploy/cloudflare-pages.md` (which also explains a fork without any script).

Useful options: `--site-name`, `--logo-url`, `--contact-email` (branding), `--api-base <origin>` (another API), `--same-origin` (you provide `/api/` yourself). Run `./install.sh --help` for the full list. The site must be served over HTTPS.

**The mirror notice.** A copy shows a small footer line, "Based on the free I'm Still Mine project", with a link to the original. `install.sh` and `make-static-zip.sh` turn it on (`showMirrorNotice: true` in `config.js`); the repository's own `site/config.js` has `false` only because it is imstillmine.com's file. Please keep it, keep `IMSM_HEATMAPS = false`, add no analytics or tracking, and do not call your site I'm Still Mine (see "What we will never do" above).

**Detection stays on our server.** A mirror contains no detector: it sends the suspect image (in shuffled pieces, see `docs/API.md`) to our API and shows the coarse verdict it gets back, under the same daily limits as on imstillmine.com.

## Licence
Apache License 2.0 for our code (see `LICENSE`). Third-party components keep their own licences (see `NOTICE`).

## Security and safety
Please report vulnerabilities privately (see `SECURITY.md`). The site is for adults: people under 18, or whose image was taken before they were 18, are told not to send any image and are pointed to Take It Down (NCMEC) and, in France, 3018. If you come across child sexual abuse material, do not download or share it. Report it immediately to the authorities: in France, internet-signalement.gouv.fr (Pharos), or Point de Contact.
