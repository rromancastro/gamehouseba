#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "$EUID" -ne 0 ]]; then echo 'Ejecutar como root (autenticación local de MySQL).'; exit 1; fi
command -v mysqldump >/dev/null
command -v gzip >/dev/null
backup_dir=/var/backups/gamehouse-dashboard
install -d -m 0700 "$backup_dir"
exec 9>"$backup_dir/.backup.lock"
flock -n 9 || exit 0
target="$backup_dir/dashboard-$(date -u +%Y%m%dT%H%M%S)-$$.sql.gz"
temp=$(mktemp "$backup_dir/.dump.XXXXXXXX")
trap 'rm -f -- "$temp"' EXIT
mysqldump --user=root --protocol=socket --single-transaction --quick --no-tablespaces --set-gtid-purged=OFF gamehouse_dashboard | gzip > "$temp"
gzip -t "$temp"
if [[ ! -s "$temp" ]]; then echo 'Respaldo vacío.' >&2; exit 1; fi
mv -- "$temp" "$target"
sha256sum "$target" > "$target.sha256"
# Retention only applies to this fixed, private backup directory, after success.
find /var/backups/gamehouse-dashboard -maxdepth 1 -type f \( -name 'dashboard-*.sql.gz' -o -name 'dashboard-*.sql.gz.sha256' \) -mtime +14 -delete
echo "Respaldo terminado: $target"
