#!/bin/bash
# Brings one version online: run.sh <commit>. Without one, the version that was online last, or else the newest.
# If the new version doesn't come up, the one before comes back.
set -euo pipefail
umask 077
cd "$(dirname "$0")"

# Made on the first start, and kept from then on.
secret() { sed -n "s/^$1=//p" .env 2>/dev/null | grep . || head -c 24 /dev/urandom | od -An -v -tx1 | tr -d ' \n'; }

up() {
  git checkout -q --detach "$1" || return 1
  local postgres redis auth
  postgres=$(secret POSTGRES_PASSWORD)
  redis=$(secret REDIS_PASSWORD)
  auth=$(secret BETTER_AUTH_SECRET)
  if [ -z "$postgres" ] || [ -z "$redis" ] || [ -z "$auth" ]; then echo 'Could not make the secrets.'; return 1; fi
  cat > .env <<END
VERSION=$1
SITE=$SITE
CONTACT_EMAIL=$(sed -n 's/^CONTACT_EMAIL=//p' settings.env)
POSTGRES_PASSWORD=$postgres
REDIS_PASSWORD=$redis
BETTER_AUTH_SECRET=$auth
END
  docker compose pull -q &&
    docker compose up -d --wait --wait-timeout 180 postgres &&
    docker compose run --rm -T api bun src/migrate.ts < /dev/null &&
    docker compose up -d --wait --wait-timeout 180 --remove-orphans &&
    # Fails on a mistake in its settings, and then goes on with the old ones.
    docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile < /dev/null
}

main() {
  source /etc/zapfront
  exec 9> /run/zapfront.lock
  flock 9

  # The owner's settings live in one encrypted value at AWS. Until they are there, this fails and is tried again.
  aws ssm get-parameter --region "$REGION" --name /zapfront/env --with-decryption --query Parameter.Value --output text > settings.env.new
  for name in LLM_API_KEY SMTP_URL MAIL_FROM CONTACT_EMAIL; do
    grep -qE "^${name}S?=." settings.env.new || { echo "$name is missing in /zapfront/env at AWS."; exit 1; }
  done
  mv settings.env.new settings.env

  git fetch -q origin main
  local old new
  old=$(cat version 2>/dev/null || true)
  new=${1:-${old:-$(git rev-parse origin/main)}}
  git merge-base --is-ancestor "$new" origin/main || { echo "$new is not on main."; exit 1; }

  # Two pushes close together, or an old run at GitHub that someone starts again
  if [ -n "$old" ] && [ "$new" != "$old" ] && git merge-base --is-ancestor "$new" "$old"; then echo "$old is online, which is newer."; exit 0; fi

  if [ -n "$old" ] && [ "$new" != "$old" ]; then ./backup.sh; fi
  if ! up "$new"; then
    # To the machine's own log: journalctl -t zapfront. Not to GitHub, whose log everyone can read.
    docker compose logs --tail 40 api worker live web caddy 2>&1 | logger -t zapfront || true
    if [ -n "$old" ] && [ "$new" != "$old" ]; then
      echo "$new did not come up. Going back to $old."
      # Not the migrations: each one works with the version before it.
      up "$old"
    fi
    exit 1
  fi
  echo "$new" > version
  if [ ! -e last-backup ]; then ./backup.sh; fi
  docker image prune -af --filter until=72h > /dev/null
  systemctl daemon-reload
  echo "$new is online."
}

# In one piece, because the checkout above replaces this file while it runs.
main "$@"; exit
