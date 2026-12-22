#!/bin/bash
# Prepares a new machine (Amazon Linux 2023, ARM). deploy/aws.yml runs it once.
set -euxo pipefail
cd "$(dirname "$0")"

dnf install -y -q docker
plugins=/usr/local/lib/docker/cli-plugins
mkdir -p "$plugins"
curl -fsSL --retry 5 -o "$plugins/docker-compose" https://github.com/docker/compose/releases/download/v5.8.1/docker-compose-linux-aarch64
echo "e169103deb35aa6633a78eca0a2a0658275d573dd689a33c839c71badfa00cce  $plugins/docker-compose" | sha256sum -c
chmod +x "$plugins/docker-compose"

# Room for a moment when the memory is full
if [ ! -e /swapfile ]; then
  dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
  chmod 600 /swapfile
  mkswap /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  swapon -a || true
fi

systemctl enable --now docker
systemctl link "$PWD"/systemd/*
# The first start is tried every minute, until the settings and the images are there.
systemctl enable --now zapfront-backup.timer zapfront-alive.timer
systemctl start --no-block zapfront.service
