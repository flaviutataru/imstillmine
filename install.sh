#!/usr/bin/env bash
# I'm Still Mine — public installer for the STATIC website only (Ubuntu / Debian).
# It installs no detector, needs no token and proxies nothing. Only the public site/ folder is copied.
#
# Two modes:
#   A) whole server:  sudo ./install.sh --domain example.org --email you@example.org [options]
#      installs nginx + certbot, copies site/ to /var/www/<domain>, writes an nginx site with the security
#      headers, and gets a Let's Encrypt certificate (webroot method).
#   B) subfolder of an existing site (nginx or Apache):  ./install.sh --path /aide [--docroot /var/www/html]
#      copies the files into <docroot>/aide, writes config.js and an .htaccess (Apache), and prints the
#      nginx headers to add. Nothing else on the server is touched: no package, no nginx file, no reload.
#
# Options:
#   --domain D          your domain (mode A, required)
#   --email E           address for Let's Encrypt expiry notices (mode A, required unless --no-tls)
#   --path /P           URL subfolder (mode B)
#   --docroot DIR       document root of the existing site in mode B (default /var/www/html)
#   --api-base URL      origin of the detection API (default https://imstillmine.com: site and API share that
#                       origin, API under /api/v1/; it only answers origins registered with us and approved:
#                       see README.md, "For webmasters")
#   --same-origin       the API is served by this same site under /api/ (you provide it)
#   --site-name NAME    branding: replaces "I'm Still Mine" in the texts (default I'm Still Mine)
#   --logo-url URL      branding: your logo (https://... or a path relative to the site folder)
#   --contact-email E   branding: replaces contact@imstillmine.com in the texts
#   --no-mirror-notice  hide the footer line "Based on the free I'm Still Mine project"
#   --www               mode A: also serve www.<domain> (redirected to <domain>)
#   --no-tls            mode A: plain HTTP only (tests, or TLS handled in front). Tool 2 needs HTTPS.
#   --with-ort          also copy site/lib/ort (12 MB, only for the optional ArcFace engine, off by default)
#   -y                  do not ask for confirmation
#   --prefix DIR        (tests) write every system path under DIR instead of /
set -euo pipefail

DOMAIN="" EMAIL="" API_BASE="https://imstillmine.com" WWW=0 TLS=1 YES=0 WITH_ORT=0 PREFIX=""
SUBPATH="" DOCROOT="/var/www/html" SITE_NAME="I’m Still Mine" LOGO_URL="" CONTACT="contact@imstillmine.com" NOTICE=true
REPO_URL="${IMSM_REPO_URL:-https://github.com/flaviutataru/imstillmine.git}"
EXIT_URL='https://www.google.com/search?q=m%C3%A9t%C3%A9o'

die() { printf 'install.sh: %s\n' "$*" >&2; exit 1; }
say() { printf '==> %s\n' "$*"; }
usage() { sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --domain)   DOMAIN="${2:-}"; shift 2 ;;
    --email)    EMAIL="${2:-}"; shift 2 ;;
    --path)     SUBPATH="${2:-}"; shift 2 ;;
    --docroot)  DOCROOT="${2:-}"; shift 2 ;;
    --api-base) API_BASE="${2:-}"; shift 2 ;;
    --same-origin) API_BASE=""; shift ;;
    --site-name) SITE_NAME="${2:-}"; shift 2 ;;
    --logo-url) LOGO_URL="${2:-}"; shift 2 ;;
    --contact-email) CONTACT="${2:-}"; shift 2 ;;
    --no-mirror-notice) NOTICE=false; shift ;;
    --www)      WWW=1; shift ;;
    --no-tls)   TLS=0; shift ;;
    --with-ort) WITH_ORT=1; shift ;;
    -y|--yes)   YES=1; shift ;;
    --prefix)   PREFIX="${2:-}"; shift 2 ;;
    -h|--help)  usage 0 ;;
    *) die "unknown option: $1 (see --help)" ;;
  esac
done

# ---- validation: every value below ends up in nginx, Apache or JavaScript files, so it is checked strictly ----
MODE=server; [ -n "$SUBPATH" ] && MODE=path
DOMAIN="${DOMAIN,,}"
if [ "$MODE" = path ]; then
  SUBPATH="/${SUBPATH#/}"; SUBPATH="${SUBPATH%/}"
  [[ "$SUBPATH" =~ ^(/[A-Za-z0-9._-]+)+$ && "$SUBPATH" != *..* ]] || die "invalid --path: $SUBPATH"
  [[ "$DOCROOT" =~ ^/[A-Za-z0-9._/-]*$ && "$DOCROOT" != *..* ]] || die "invalid --docroot: $DOCROOT"
  TLS=0
else
  [ -n "$DOMAIN" ] || die "--domain is required (or --path for a subfolder install)"
fi
if [ -n "$DOMAIN" ]; then
  [[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]] || die "invalid domain: $DOMAIN"
fi
if [ "$TLS" = 1 ]; then
  [ -n "$EMAIL" ] || die "--email is required (or use --no-tls)"
  [[ "$EMAIL" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "invalid email: $EMAIL"
fi
API_BASE="${API_BASE%/}"
if [ -n "$API_BASE" ]; then
  [[ "$API_BASE" =~ ^https://[a-z0-9.-]+(:[0-9]{1,5})?$ ]] || die "--api-base must be an origin like https://api.example.org (https, no path)"
fi
# branding values are written into a JavaScript string: no quotes, backslashes, < > or control characters
BAD_CHARS="'\"\\<>\`"
for v in "$SITE_NAME" "$LOGO_URL" "$CONTACT"; do
  [[ "$v" == *["$BAD_CHARS"]* ]] && die "branding values must not contain quotes, backslashes or < >: $v"
  [[ "$v" =~ [[:cntrl:]] ]] && die "control characters are not allowed in branding values"
done
{ [ -n "$SITE_NAME" ] && [ "${#SITE_NAME}" -le 60 ]; } || die "--site-name: 1 to 60 characters"
if [ -n "$LOGO_URL" ]; then
  [[ "$LOGO_URL" =~ ^(https://[^[:space:]]+|[A-Za-z0-9._/-]+)$ && "$LOGO_URL" != *..* && "$LOGO_URL" != //* ]] \
    || die "--logo-url must be https://... or a path relative to the site folder"
fi
[[ "$CONTACT" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || die "invalid --contact-email"

if [ -n "$PREFIX" ]; then
  PREFIX="$(cd "$PREFIX" && pwd)" || die "prefix not found"
elif [ "$MODE" = server ] && [ "$(id -u)" -ne 0 ]; then
  die "run as root (sudo)"
fi

ETC_NGINX="$PREFIX/etc/nginx"
if [ "$MODE" = path ]; then WEBROOT="$PREFIX$DOCROOT$SUBPATH"; else WEBROOT="$PREFIX/var/www/$DOMAIN"; fi
LE_LIVE="/etc/letsencrypt/live/$DOMAIN"          # path written into nginx (real path, even in tests)
CONF="$ETC_NGINX/sites-available/$DOMAIN.conf"
NAMES="$DOMAIN"; [ "$WWW" = 1 ] && NAMES="$DOMAIN www.$DOMAIN"
CONNECT="'self'"; [ -n "$API_BASE" ] && CONNECT="'self' $API_BASE"
CSP="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src $CONNECT; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
PERM="camera=(self), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=()"

if [ "$MODE" = path ]; then TLS_DESC="your existing site's"
elif [ "$TLS" = 1 ]; then TLS_DESC="Let's Encrypt (webroot), contact $EMAIL"
else TLS_DESC="none (--no-tls)"; fi
cat <<EOF
I'm Still Mine — static site installer ($MODE mode)
  site name  : $SITE_NAME
  where      : $([ "$MODE" = path ] && echo "subfolder $SUBPATH" || echo "$NAMES")
  files      : $WEBROOT
  API origin : ${API_BASE:-same origin (/api/ must be provided by you)}
  TLS        : $TLS_DESC
EOF
if [ "$YES" != 1 ]; then
  read -r -p "Continue? [y/N] " a
  [[ "$a" =~ ^[yY] ]] || die "cancelled"
fi

# ---- 1. packages (whole-server mode only) ----
if [ "$MODE" = server ]; then
  say "Installing nginx and certbot"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  if [ "$TLS" = 1 ]; then apt-get install -y -qq nginx certbot; else apt-get install -y -qq nginx; fi
fi

# ---- 2. site files ----
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
if [ -f "$SRC_DIR/site/index.html" ]; then
  SITE_SRC="$SRC_DIR/site"
else
  say "site/ not found next to this script: cloning $REPO_URL"
  command -v git >/dev/null 2>&1 || die "git is needed to fetch the site (or run this script from a clone of the repository)"
  git clone --depth 1 "$REPO_URL" "$TMP/repo"
  SITE_SRC="$TMP/repo/site"
fi
say "Copying the site to $WEBROOT"
mkdir -p "$TMP/site"
cp -a "$SITE_SRC/." "$TMP/site/"
[ "$WITH_ORT" = 1 ] || rm -rf "$TMP/site/lib/ort"
rm -f "$TMP/site/_headers"            # Netlify/Cloudflare-Pages only; nginx/Apache get real headers below
find "$TMP/site" -mindepth 1 -name '.*' -prune -exec rm -rf {} +

cat > "$TMP/site/config.js" <<EOF
/* Written by install.sh on $(date -u +%Y-%m-%d). See the comments in the repository's site/config.js. */
window.IMSM_API_BASE = '$API_BASE';
window.IMSM_HEATMAPS = false;
window.IMSM_EXIT_URL = '$EXIT_URL';
window.IMSM_BRAND = {
  siteName: '$SITE_NAME',
  logoUrl: '$LOGO_URL',
  contactEmail: '$CONTACT',
  showMirrorNotice: $NOTICE
};
EOF
# the <meta> CSP in index.html must allow the same API origin as the header (both policies apply)
grep -q "connect-src [^;]*;" "$TMP/site/index.html" || die "index.html: meta CSP not found"
sed -i "s#connect-src [^;]*;#connect-src $CONNECT;#" "$TMP/site/index.html"

mkdir -p "$(dirname "$WEBROOT")"
if [ -d "$WEBROOT" ]; then rm -rf "$WEBROOT.old"; mv "$WEBROOT" "$WEBROOT.old"; fi
mv "$TMP/site" "$WEBROOT"
rm -rf "$WEBROOT.old"
chmod -R u=rwX,go=rX "$WEBROOT"

# ---- mode B: subfolder of an existing site — stop here ----
if [ "$MODE" = path ]; then
  cat > "$WEBROOT/.htaccess" <<EOF
# I'm Still Mine — headers for this folder only (written by install.sh). nginx ignores this file.
Options -Indexes
DirectoryIndex index.html
AddType text/javascript .mjs
AddType application/wasm .wasm
<IfModule mod_headers.c>
  Header always set Content-Security-Policy "$CSP; frame-ancestors 'none'"
  Header always set Referrer-Policy "no-referrer"
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Permissions-Policy "$PERM"
</IfModule>
EOF
  say "Files copied to $WEBROOT (nothing else on this server was changed)"
  cat <<EOF

Apache: the .htaccess in that folder sets the security headers (needs mod_headers and AllowOverride FileInfo).
nginx: add this block inside the existing server { } of your site, then: nginx -t && systemctl reload nginx

    location $SUBPATH/ {
        add_header Content-Security-Policy "$CSP; frame-ancestors 'none'" always;
        add_header Referrer-Policy "no-referrer" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Permissions-Policy "$PERM" always;
        location ~ \.mjs\$  { default_type text/javascript; }
        location ~ \.wasm\$ { default_type application/wasm; }
    }

(nginx: add_header lines of the server block are not inherited inside this location; that is expected.)
The page must be served over HTTPS: tool 2 needs it.
EOF
  if [ -n "$API_BASE" ]; then
    echo "API: $API_BASE must accept your site's origin (CORS). For https://imstillmine.com, register your origin"
    echo "     on https://imstillmine.com/#webmaster first: see README.md, \"For webmasters\"."
  fi
  exit 0
fi

# ---- 3. nginx (mode A) ----
headers() {   # $1 = 1 to add HSTS
  cat <<EOF
    add_header Content-Security-Policy "$CSP; frame-ancestors 'none'" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Cross-Origin-Opener-Policy "same-origin" always;
    add_header Permissions-Policy "$PERM" always;
EOF
  if [ "$1" = 1 ]; then echo '    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;'; fi
}
API_NOTE=""
if [ -z "$API_BASE" ]; then
  # shellcheck disable=SC2016  # $remote_addr is nginx syntax, kept literal
  API_NOTE='    # Same-origin API: this installer proxies nothing. Provide /api/ yourself, for example:
    # location /api/ { client_max_body_size 300k; proxy_set_header X-Real-IP $remote_addr; proxy_pass http://127.0.0.1:8080; }
    # (see docs/nginx.conf in the repository for rate limits that suit chunked uploads)'
fi
site_body() {
  cat <<EOF
    root $WEBROOT;
    index index.html;
    charset utf-8;
    server_tokens off;
    access_log off;
    error_log /var/log/nginx/$DOMAIN.error.log crit;
$(headers "$1")
    gzip on;
    gzip_types application/json application/javascript text/javascript text/css image/svg+xml application/wasm;
    location ~ \.mjs\$   { default_type text/javascript; }
    location ~ \.wasm\$  { default_type application/wasm; expires 30d; }
    location ~ \.bin\$   { default_type application/octet-stream; expires 30d; }
    location ~ \.woff2\$ { expires 30d; }
    location /.well-known/acme-challenge/ { root $WEBROOT; }
$API_NOTE
    location / { try_files \$uri \$uri/ /index.html; }
EOF
}
write_http_only() {
  cat > "$CONF" <<EOF
# I'm Still Mine — static site for $DOMAIN (written by install.sh, plain HTTP)
server {
    listen 80;
    server_name $NAMES;
$(site_body 0)
}
EOF
}
write_tls() {
  local redirect_www=""
  if [ "$WWW" = 1 ]; then
    redirect_www="
server {
    listen 443 ssl http2;
    server_name www.$DOMAIN;
    ssl_certificate     $LE_LIVE/fullchain.pem;
    ssl_certificate_key $LE_LIVE/privkey.pem;
    return 301 https://$DOMAIN\$request_uri;
}"
  fi
  cat > "$CONF" <<EOF
# I'm Still Mine — static site for $DOMAIN (written by install.sh)
server {
    listen 80;
    server_name $NAMES;
    server_tokens off;
    location /.well-known/acme-challenge/ { root $WEBROOT; }
    location / { return 301 https://$DOMAIN\$request_uri; }
}
$redirect_www
server {
    listen 443 ssl http2;
    server_name $DOMAIN;
    ssl_certificate     $LE_LIVE/fullchain.pem;
    ssl_certificate_key $LE_LIVE/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
$(site_body 1)
}
EOF
}

say "Writing $CONF"
mkdir -p "$ETC_NGINX/sites-available" "$ETC_NGINX/sites-enabled"
write_http_only
ln -sf "$CONF" "$ETC_NGINX/sites-enabled/$DOMAIN.conf"
nginx -t
systemctl reload nginx || systemctl restart nginx

# ---- 4. certificate (webroot: nginx keeps running, certbot does not edit the config) ----
if [ "$TLS" = 1 ]; then
  say "Requesting a Let's Encrypt certificate"
  CERT_ARGS=(-d "$DOMAIN"); [ "$WWW" = 1 ] && CERT_ARGS+=(-d "www.$DOMAIN")
  certbot certonly --webroot -w "$WEBROOT" "${CERT_ARGS[@]}" \
    --email "$EMAIL" --agree-tos --no-eff-email --non-interactive --keep-until-expiring \
    --deploy-hook "systemctl reload nginx"
  write_tls
  nginx -t
  systemctl reload nginx
fi

say "Done: $( [ "$TLS" = 1 ] && echo "https" || echo "http" )://$DOMAIN/"
if [ -z "$API_BASE" ]; then
  echo "Note: the site calls /api/v1/... on $DOMAIN. Nothing answers there yet: provide that API yourself"
  echo "      (reverse proxy in $CONF), or re-run without --same-origin."
else
  echo "Note: $API_BASE must accept https://$DOMAIN as an origin (CORS). For https://imstillmine.com,"
  echo "      register that origin on https://imstillmine.com/#webmaster first: see README.md, \"For webmasters\"."
fi
