#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Serves the Monitor SPA from Apache and disables the Zabbix PHP UI.
# Only api_jsonrpc.php stays reachable (at / and the legacy /zabbix path).
# Usage: monitor-web.sh [spa-tarball]   (tarball = packed web/dist contents)
set -euo pipefail

if [ "${1:-}" != '' ]; then
  sudo rm -rf /var/www/monitor
  sudo mkdir -p /var/www/monitor
  sudo tar -xzf "$1" -C /var/www/monitor
fi
sudo mkdir -p /var/www/monitor

sudo tee /etc/apache2/sites-available/monitor.conf >/dev/null <<'APACHE'
<VirtualHost *:80>
    DocumentRoot /var/www/monitor
    <Directory /var/www/monitor>
        Require all granted
        FallbackResource /index.html
    </Directory>

    Alias /api_jsonrpc.php /usr/share/zabbix/ui/api_jsonrpc.php
    Alias /zabbix/api_jsonrpc.php /usr/share/zabbix/ui/api_jsonrpc.php
    <Directory /usr/share/zabbix/ui>
        Options FollowSymLinks
        AllowOverride None
        Require all denied
        <Files api_jsonrpc.php>
            Require all granted
        </Files>
        <IfModule php_module>
            php_value max_execution_time 300
            php_value memory_limit 128M
            php_value post_max_size 16M
            php_value upload_max_filesize 2M
            php_value max_input_time 300
            php_value max_input_vars 10000
        </IfModule>
    </Directory>
</VirtualHost>
APACHE

sudo a2dissite 000-default >/dev/null
sudo a2disconf zabbix >/dev/null
sudo a2ensite monitor >/dev/null
sudo systemctl reload apache2

if [ -f /var/www/monitor/index.html ]; then
  curl -fsS http://localhost/ >/dev/null
fi
curl -fsS -X POST http://localhost/api_jsonrpc.php \
  -H 'Content-Type: application/json-rpc' \
  -d '{"jsonrpc":"2.0","method":"apiinfo.version","params":{},"id":1}'
echo
