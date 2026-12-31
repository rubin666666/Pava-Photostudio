#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/pava
job=${1:-}
rollback=no

check() {
  local domain
  domain=$(docker compose exec -T caddy printenv DOMAIN) || return 1
  [[ "$domain" =~ ^[A-Za-z0-9.-]+$ ]] || return 1
  curl -qfsS --max-time 15 --resolve "$domain:443:127.0.0.1" "https://$domain/health" |
    grep -Eq '"status":[[:space:]]*"ok"' || return 1
  curl -qfsS --max-time 15 --resolve "$domain:443:127.0.0.1" "https://$domain/api/booking/config" |
    grep -Eq '"packages":[[:space:]]*\[\{' || return 1
}

start_app() {
  docker compose up -d --no-deps --no-build --wait --wait-timeout 120 app || return 1
  check
}

finish() {
  local rc=$?
  if (( rc == 0 )); then return; fi
  echo "PAVA $job failed" >&2
  if [[ "$rollback" == yes ]]; then
    echo "Restoring previous image; updates paused" >&2
    touch /srv/pava/update.failed || echo 'Cannot pause updates; disable cron!' >&2
    if ! docker tag pava-app:previous pava-app:current || ! start_app; then
      echo 'Rollback failed; manual intervention required!' >&2
    fi
  fi
  if [[ -f /etc/pava-alert.curl ]]; then
    curl -qfsS --config /etc/pava-alert.curl --proto '=https' --max-time 15 \
      --data-urlencode "error=PAVA $job failed" -o /dev/null
  fi
}

case "$job" in
  backup|update|check) trap finish EXIT ;;
  *) echo 'Usage: bash deploy/maintenance.sh backup|update|check' >&2; exit 2 ;;
esac

if [[ "$job" == check ]]; then check; exit 0; fi
exec 9>/srv/pava/maintenance.lock
flock -w 600 9
backup() {
  docker compose run --rm -T --no-deps ops
}
if [[ "$job" == backup ]]; then backup; exit 0; fi

[[ ! -e /srv/pava/update.failed ]] || { echo 'Updates paused' >&2; exit 1; }
[[ $(git branch --show-current) == main ]]
changes=$(git status --porcelain)
[[ -z "$changes" ]] || { echo 'Dirty checkout' >&2; exit 1; }
GIT_TERMINAL_PROMPT=0 git fetch --no-tags origin refs/heads/main
target=$(git rev-parse FETCH_HEAD)
[[ "$target" != "$(git rev-parse HEAD)" ]] || exit 0
git merge-base --is-ancestor HEAD "$target"
# Include Compose's auto-loaded overrides and Dockerfile-specific ignore rules.
git diff --quiet HEAD "$target" -- deploy ':(top,glob)compose*.y*ml' ':(top,glob)docker-compose*.y*ml' \
  Dockerfile Dockerfile.dockerignore .dockerignore .gitattributes .env .env.example || {
  echo 'Deployment configuration changed; review and deploy manually' >&2
  exit 1
}

check
docker compose exec -T app node -e '
  const u = new URL(process.env.PUBLIC_URL);
  if (u.protocol!=="https:" || /^(localhost|127\.0\.0\.1)$|\.(invalid|test|localhost)$/.test(u.hostname) ||
      !process.env.ADMIN_TOKEN || process.env.ADMIN_TOKEN.length<32) process.exit(1);
'
git archive "$target" | docker build --target test -
git archive "$target" | docker build --target production -t pava-app:candidate -
backup
docker tag pava-app:current pava-app:previous
rollback=yes
docker tag pava-app:candidate pava-app:current
start_app
git merge --ff-only "$target"
rollback=no
