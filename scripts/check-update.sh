#!/usr/bin/env bash
# Run the actual failure handler with no Docker, network or persistent writes.
set -euo pipefail
script="$(dirname "$0")/../deploy/maintenance.sh"
bash -n "$script"
trace=$(
  source <(sed -n '/^check() {/,/^}/p; /^start_app() {/,/^}/p; /^finish() {/,/^}/p' "$script")
  job=update
  rollback=yes
  touch(){ echo "pause $*"; }
  docker(){
    if [[ "$*" == *'printenv DOMAIN' ]]; then echo studio.invalid; else echo "$*"; fi
  }
  curl(){ echo '{"status":"ok","packages":[{}]}'; }
  false || finish
)
grep -Fq 'pause /srv/pava/update.failed' <<<"$trace"
grep -Fq 'tag pava-app:previous pava-app:current' <<<"$trace"
grep -Fq 'compose up -d' <<<"$trace"
echo 'Simulated rollback OK'
