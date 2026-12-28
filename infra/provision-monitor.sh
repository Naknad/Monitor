#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Idempotent provisioning of the Monitor appliance: Zabbix 8.0 + PostgreSQL 16
# with baseline hardening. Run inside the Ubuntu 24.04 guest with the DB password
# as the first argument.
set -euo pipefail

DB_PASSWORD="${1:?usage: provision-monitor.sh <db-password>}"
export DEBIAN_FRONTEND=noninteractive

sudo apt-get update -y
sudo apt-get install -y postgresql php8.3-pgsql curl ca-certificates unattended-upgrades

if [ ! -f /etc/apt/sources.list.d/zabbix.list ]; then
  curl -fsSL -o /tmp/zabbix-release.deb \
    "https://repo.zabbix.com/zabbix/8.0/release/ubuntu/pool/main/z/zabbix-release/zabbix-release_latest_8.0+ubuntu24.04_all.deb"
  sudo dpkg -i /tmp/zabbix-release.deb
  sudo apt-get update -y
fi

sudo apt-get install -y zabbix-server-pgsql zabbix-frontend-php zabbix-apache-conf zabbix-sql-scripts zabbix-agent2 zabbix-sender
sudo apt-get upgrade -y

sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='zabbix'" | grep -q 1 \
  || sudo -u postgres psql -c "CREATE USER zabbix WITH PASSWORD '${DB_PASSWORD}'"
sudo -u postgres psql -c "ALTER USER zabbix WITH PASSWORD '${DB_PASSWORD}'"
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='zabbix'" | grep -q 1 \
  || sudo -u postgres psql -c "CREATE DATABASE zabbix OWNER zabbix"

TABLE_COUNT=$(PGPASSWORD="${DB_PASSWORD}" psql -h 127.0.0.1 -U zabbix -d zabbix -tAc \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public'")
if [ "${TABLE_COUNT}" = "0" ]; then
  zcat /usr/share/zabbix/sql-scripts/postgresql/server.sql.gz \
    | PGPASSWORD="${DB_PASSWORD}" psql -h 127.0.0.1 -U zabbix -d zabbix
fi

sudo sed -i '/^# DBPassword=/d;/^DBPassword=/d;/^# CacheSize=/d;/^CacheSize=/d;/^# HistoryCacheSize=/d;/^HistoryCacheSize=/d;/^# ValueCacheSize=/d;/^ValueCacheSize=/d' \
  /etc/zabbix/zabbix_server.conf
cat <<CONF | sudo tee -a /etc/zabbix/zabbix_server.conf >/dev/null
DBPassword=${DB_PASSWORD}
CacheSize=64M
HistoryCacheSize=32M
ValueCacheSize=64M
CONF

sudo tee /etc/zabbix/web/zabbix.conf.php >/dev/null <<'PHP'
<?php
$DB['TYPE'] = 'POSTGRESQL';
$DB['SERVER'] = 'localhost';
$DB['PORT'] = '5432';
$DB['DATABASE'] = 'zabbix';
$DB['USER'] = 'zabbix';
$DB['PASSWORD'] = '__DB_PASSWORD__';
$DB['SCHEMA'] = '';
$DB['ENCRYPTION'] = false;
$DB['VERIFY_HOST'] = false;
$DB['DOUBLE_IEEE754'] = true;
$ZBX_SERVER_NAME = 'Monitor';
$IMAGE_FORMAT_DEFAULT = IMAGE_FORMAT_PNG;
PHP
sudo sed -i "s/__DB_PASSWORD__/${DB_PASSWORD}/" /etc/zabbix/web/zabbix.conf.php
sudo chown root:www-data /etc/zabbix/web/zabbix.conf.php
sudo chmod 640 /etc/zabbix/web/zabbix.conf.php

for conf_dir in /etc/php/*/apache2/conf.d; do
  printf 'date.timezone = UTC\nexpose_php = Off\n' | sudo tee "${conf_dir}/99-monitor.ini" >/dev/null
done
sudo sed -i 's/^php_value date.timezone.*/php_value date.timezone UTC/' /etc/zabbix/apache.conf

sudo tee /etc/apache2/conf-available/monitor-hardening.conf >/dev/null <<'APACHE'
ServerTokens Prod
ServerSignature Off
TraceEnable Off
APACHE
sudo a2enconf monitor-hardening >/dev/null

sudo tee /etc/ssh/sshd_config.d/60-monitor.conf >/dev/null <<'SSHD'
PasswordAuthentication no
PermitRootLogin no
X11Forwarding no
SSHD
sudo systemctl restart ssh

# With VirtualBox NAT every host connection reaches the guest from 10.0.2.0/24;
# anything else has no path in and stays denied.
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 10.0.2.0/24 to any port 22 proto tcp
sudo ufw allow from 10.0.2.0/24 to any port 80 proto tcp
sudo ufw allow from 10.0.2.0/24 to any port 10051 proto tcp
sudo ufw --force enable

printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
  | sudo tee /etc/apt/apt.conf.d/20auto-upgrades >/dev/null
sudo systemctl enable --now unattended-upgrades

sudo systemctl enable --now postgresql apache2 zabbix-server zabbix-agent2
sudo systemctl restart zabbix-server zabbix-agent2 apache2

sudo touch /var/lib/monitor-provisioned
sleep 5
systemctl is-active postgresql apache2 zabbix-server zabbix-agent2
curl -fsS -X POST http://localhost/zabbix/api_jsonrpc.php \
  -H 'Content-Type: application/json-rpc' \
  -d '{"jsonrpc":"2.0","method":"apiinfo.version","params":{},"id":1}'
echo