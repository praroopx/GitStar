#!/bin/bash
# Puts a backup back: restore.sh <name>, or "newest". Without a name it lists them.
# What is there now is not deleted. It stays as a second database, whose name is shown at the end.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
source /etc/zapfront

list() { aws s3 ls --region "$REGION" "s3://$BUCKET/" | awk '{ print $4 }' | sort; }
if [ -z "${1:-}" ]; then list; exit; fi
name=$1
if [ "$name" = newest ]; then name=$(list | tail -1); fi

exec 9> /run/zapfront.lock
flock 9
file=$(mktemp /var/tmp/zapfront.XXXXXX)
trap 'rm -f "$file"' EXIT
aws s3 cp --region "$REGION" --only-show-errors "s3://$BUCKET/$name" "$file"

sql() { docker compose exec -T postgres psql -U crm -d postgres -v ON_ERROR_STOP=1 -qc "$1" < /dev/null; }
sql 'drop database if exists restoring'
sql 'create database restoring'
docker compose exec -T postgres pg_restore -U crm -d restoring --exit-on-error < "$file"

# Only now, when all of it is there, do people notice something.
before="before_$(date -u +%Y%m%d_%H%M%S)"
docker compose stop api live worker
sql 'select pg_terminate_backend(pid) from pg_stat_activity where datname in ('"'crm', 'restoring'"') and pid <> pg_backend_pid()' > /dev/null
sql "alter database crm rename to $before"
sql 'alter database restoring rename to crm'
# The backup may be older than the newest migrations.
docker compose run --rm -T api bun src/migrate.ts < /dev/null
docker compose up -d --wait
echo "$name is back. What was there before is in the database $before. When all is well, delete that one:"
echo "sudo docker exec zapfront-postgres-1 psql -U crm -d postgres -c 'drop database $before'"
