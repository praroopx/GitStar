#!/bin/bash
# Saves the whole database in the backup bucket. Every night, and before each update.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
source /etc/zapfront

file=$(mktemp /var/tmp/zapfront.XXXXXX)
trap 'rm -f "$file"' EXIT
docker compose exec -T postgres pg_dump -U crm -Fc crm < /dev/null > "$file"
# Reads its list of contents, so half a file never counts as a backup.
docker compose exec -T postgres pg_restore -l < "$file" > /dev/null
name=$(date -u +%Y-%m-%dT%H-%M-%SZ).dump
aws s3 cp --region "$REGION" --only-show-errors "$file" "s3://$BUCKET/$name"
touch last-backup
echo "Saved $name ($(stat -c %s "$file") bytes)."
