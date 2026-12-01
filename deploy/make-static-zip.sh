#!/usr/bin/env bash
# Build a zip of the static site for hosts without nginx: Netlify / Cloudflare Pages (_headers) and
# Apache / shared hosting such as o2switch (.htaccess). Both files carry the same security headers as
# docs/nginx.conf. No token, no private code: only the public site/ folder.
#
# Usage: deploy/make-static-zip.sh [--api-base https://imstillmine.com | --same-origin] [--out imstillmine-site.zip] [--with-ort]
#   --api-base defaults to https://imstillmine.com (site and API share that origin, API under /api/v1/). It only
#   answers origins registered with us and approved: see README.md, "For webmasters".
#   --same-origin: the page calls /api/v1/... on the host that serves it (you provide that API yourself).
set -euo pipefail
API_BASE="https://imstillmine.com" OUT="imstillmine-site.zip" WITH_ORT=0
die() { printf 'make-static-zip.sh: %s\n' "$*" >&2; exit 1; }
while [ $# -gt 0 ]; do
  case "$1" in
    --api-base) API_BASE="${2:-}"; shift 2 ;;
    --same-origin) API_BASE=""; shift ;;
    --out)      OUT="${2:-}"; shift 2 ;;
    --with-ort) WITH_ORT=1; shift ;;
    -h|--help)  sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
done
API_BASE="${API_BASE%/}"
if [ -n "$API_BASE" ]; then
  [[ "$API_BASE" =~ ^https://[a-z0-9.-]+(:[0-9]{1,5})?$ ]] || die "--api-base must be an origin like https://imstillmine.com (https, no path)"
fi
command -v zip >/dev/null 2>&1 || die "zip is required (apt install zip)"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/site/index.html" ] || die "site/ not found"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
D="$TMP/site"; mkdir -p "$D"
cp -a "$ROOT/site/." "$D/"
[ "$WITH_ORT" = 1 ] || rm -rf "$D/lib/ort"

CONNECT="'self'"; [ -n "$API_BASE" ] && CONNECT="'self' $API_BASE"
CSP="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src $CONNECT; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
PERM="camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()"

cat > "$D/config.js" <<EOF
/* Written by deploy/make-static-zip.sh. See the comments in the repository's site/config.js. */
window.IMSM_API_BASE = '$API_BASE';
window.IMSM_HEATMAPS = false;
window.IMSM_EXIT_URL = 'https://www.google.com/search?q=m%C3%A9t%C3%A9o';
EOF
# the <meta> CSP in index.html must allow the same API origin as the headers above (both policies apply)
grep -q "connect-src [^;]*;" "$D/index.html" || die "index.html: meta CSP not found"
sed -i.bak "s#connect-src [^;]*;#connect-src $CONNECT;#" "$D/index.html" && rm -f "$D/index.html.bak"

# Netlify and Cloudflare Pages
cat > "$D/_headers" <<EOF
/*
  Content-Security-Policy: $CSP
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Permissions-Policy: $PERM
EOF

# Apache (mod_headers; mod_rewrite for HTTPS redirect if available)
cat > "$D/.htaccess" <<EOF
# I'm Still Mine — security headers for Apache / shared hosting (written by deploy/make-static-zip.sh)
Options -Indexes
DirectoryIndex index.html
AddType text/javascript .mjs
AddType application/wasm .wasm
AddDefaultCharset utf-8
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "$CSP"
  Header always set Referrer-Policy "no-referrer"
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Cross-Origin-Opener-Policy "same-origin"
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains" "expr=%{HTTPS} == 'on'"
  Header always set Permissions-Policy "$PERM"
  Header unset X-Powered-By
</IfModule>
EOF

rm -f "$OUT"
(cd "$D" && zip -qr -X "$OUT" . -x '.git*')
printf 'Wrote %s\n' "$OUT"
if [ -n "$API_BASE" ]; then
  printf "API: %s (connect-src allows it). It must accept your site's origin (CORS): for https://imstillmine.com,\n" "$API_BASE"
  printf '     register that origin on https://imstillmine.com/#webmaster first (README.md, "For webmasters").\n'
else
  printf 'Note: same-origin API: the page calls /api/v1/... on the host that serves it. Provide it, or rebuild without --same-origin.\n'
fi
