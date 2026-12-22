#!/bin/bash
# Every minute: tells AWS that all is well. When this stops, for whatever reason, AWS sends the owner an email.
set -euo pipefail
cd "$(dirname "$0")"
source /etc/zapfront

curl -fsS -m 20 -o /dev/null "$SITE/health"
curl -fsS -m 20 -o /dev/null "$SITE/"
[ -n "$(docker compose ps -q --status running worker)" ] || { echo 'The worker is not running.'; exit 1; }
[ "$(df --output=pcent / | tail -1 | tr -dc 0-9)" -lt 90 ] || { echo 'The disk is almost full.'; exit 1; }
[ $(($(date +%s) - $(stat -c %Y last-backup))) -lt 93600 ] || { echo 'The newest backup is older than 26 hours.'; exit 1; }
aws cloudwatch put-metric-data --region "$REGION" --namespace Zapfront --metric-name Alive --value 1
