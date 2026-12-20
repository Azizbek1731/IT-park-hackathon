#!/usr/bin/env bash
# Builds NeuroAI on this computer and ships it to the server as a new release.
#
#   ./scripts/deploy.sh            # deploy the committed HEAD
#   ./scripts/deploy.sh rollback   # switch back to the previous release
#
# The server (shared with other projects) only runs the finished build: no
# compiling there, so its memory stays free for the other apps.
# Layout on the server, see deploy/README.md:
#   /srv/neuroai/releases/<time>-<commit>/   one directory per deploy
#   /srv/neuroai/current -> releases/…        what pm2 runs
#   /srv/neuroai/.env                          secrets (chmod 600), never in git
set -euo pipefail

HOST="${DEPLOY_HOST:-ubuntu@46.8.194.85}"
APP=/srv/neuroai
KEEP=5

cd "$(dirname "$0")/.."

remote() { ssh -o BatchMode=yes "$HOST" "$@"; }

if [[ "${1:-}" == "rollback" ]]; then
  remote bash -s <<'REMOTE'
set -euo pipefail
APP=/srv/neuroai
current=$(basename "$(readlink "$APP/current")")
# Release names start with their UTC time, so sorting by name is sorting by age.
previous=$(ls -1 "$APP/releases" | sort | awk -v c="$current" '$0 == c { print p; exit } { p = $0 }')
[[ -n "$previous" ]] || { echo "No earlier release to roll back to."; exit 1; }
ln -sfn "releases/$previous" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
pm2 reload neuroai --update-env >/dev/null
echo "Rolled back to $previous"
REMOTE
  exit 0
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Uncommitted changes: commit first, so the server runs exactly what is in git." >&2
  exit 1
fi

RELEASE="$(date -u +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)"
echo "▸ Building $RELEASE"
[[ -f public/mediapipe/wasm/vision_wasm_internal.wasm ]] || node scripts/copy-mediapipe.mjs
# A clean build: a stale Turbopack cache once shipped CSS that no longer matched the source.
rm -rf .next/cache .next/standalone
NEXT_TELEMETRY_DISABLED=1 npx next build

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
chmod 755 "$STAGE" # mktemp makes it private, but nginx reads public/ inside the release
cp -R .next/standalone/. "$STAGE/"
cp -R .next/static "$STAGE/.next/static"
cp -R public "$STAGE/public"
# Secrets live only in /srv/neuroai/.env on the server; the local dev database stays local.
rm -rf "$STAGE"/.env* "$STAGE/.data"
# sharp is only for next/image (unused here) and was built for this Mac, not for Linux.
rm -rf "$STAGE/node_modules/sharp" "$STAGE/node_modules/@img"
# PGlite (22 MB) is the database of local development; the server has DATABASE_URL.
rm -rf "$STAGE/node_modules/@electric-sql" "$STAGE/.next/node_modules/@electric-sql"
# nginx sends public/ itself (deploy/nginx-neuroai.conf). The camera module is compressed once
# here, 14.7 MB to 4 MB, instead of on the server for every phone.
find "$STAGE/public/mediapipe/wasm" -type f -exec gzip -9 -n -k {} +
# A phone recognises an unchanged file by its date, so all of public/ gets one that only moves
# when these files or the packages change, not with every build, clone or deploy.
PUBLIC_DATE="$(TZ=UTC git log -1 --date=format-local:%Y-%m-%dT%H:%M:%SZ --format=%cd -- public package-lock.json scripts/copy-mediapipe.mjs)"
find "$STAGE/public" -type f -exec touch -d "$PUBLIC_DATE" {} +
if find "$STAGE" -name "*.node" | grep -q .; then
  echo "Native .node modules in the bundle would not run on the Linux server:" >&2
  find "$STAGE" -name "*.node" >&2
  exit 1
fi

echo "▸ Uploading ($(du -sh "$STAGE" | cut -f1))"
if ! COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -C "$STAGE" -czf - . \
  | remote "mkdir -p $APP/releases/$RELEASE && tar --warning=no-unknown-keyword -C $APP/releases/$RELEASE -xzf -"; then
  echo "Upload failed (SSH dropped?). The live site is unchanged; run the script again." >&2
  remote "rm -rf $APP/releases/$RELEASE" || true
  exit 1
fi

echo "▸ Activating"
remote bash -s -- "$RELEASE" "$KEEP" <<'REMOTE'
set -euo pipefail
RELEASE=$1; KEEP=$2; APP=/srv/neuroai
previous=$(readlink "$APP/current" 2>/dev/null || true)
ln -sfn "releases/$RELEASE" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
if pm2 describe neuroai >/dev/null 2>&1; then
  pm2 reload neuroai --update-env >/dev/null
else
  pm2 start "$APP/ecosystem.config.cjs" >/dev/null
  pm2 save >/dev/null
fi

# Signs in as the demo patient and opens their panel: that takes the migrations, the database and
# the pages. With DEMO_LOGIN=off only the sign-in page can be asked.
healthy() {
  local site="http://127.0.0.1:3230" cookie
  # With nginx's header: some routing errors only show up behind HTTPS.
  curl -fs -o /dev/null "$site/api/status" && curl -fs -o /dev/null -H "X-Forwarded-Proto: https" "$site/kirish" || return 1
  if grep -q '^DEMO_LOGIN=off' "$APP/.env"; then return 0; fi
  cookie=$(curl -fs -o /dev/null -D - -H "Content-Type: application/json" -d '{"as":"patient"}' "$site/api/auth/demo" \
    | tr -d '\r' | sed -n 's/^[Ss]et-[Cc]ookie: \(neuroai_session=[^;]*\).*/\1/p') || return 1
  curl -fs -H "Cookie: $cookie" -H "X-Forwarded-Proto: https" "$site/panel" | grep -c "Karim aka" >/dev/null
}

ok=""
for _ in $(seq 1 40); do
  if healthy; then ok=1; break; fi
  sleep 1
done
if [[ -z "$ok" ]]; then
  echo "New release did not answer; recent log:" >&2
  pm2 logs neuroai --lines 40 --nostream >&2 || true
  if [[ -n "$previous" ]]; then
    ln -sfn "$previous" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
    pm2 reload neuroai --update-env >/dev/null
    echo "Rolled back to $previous" >&2
  fi
  exit 1
fi

ls -1dt "$APP"/releases/* | tail -n +"$((KEEP + 1))" | xargs -r rm -rf
echo "Live: $RELEASE"
REMOTE

echo "▸ https://neuroai.com.uz"
