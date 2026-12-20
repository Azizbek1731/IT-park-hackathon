#!/usr/bin/env bash
# NeuroAI bazasining tungi zaxirasi (46.8.194.85). Oʻrnatish:
#   sudo install -m 755 deploy/backup-neuroai.sh /usr/local/bin/backup-neuroai
#   echo '30 3 * * * root /usr/local/bin/backup-neuroai >> /var/log/neuroai-backup.log 2>&1' | sudo tee /etc/cron.d/neuroai-backup
# Natija: /srv/_backups/neuroai/neuroai-YYYYMMDD-HHMMSS.sql.gz (0600), oxirgi 7 tasi.
# Tiklash (jadvallar egasi neuroai boʻlib qolishi uchun SET ROLE bilan):
#   sudo cat <fayl> | gunzip | sudo -u postgres psql -v ON_ERROR_STOP=1 --single-transaction -c 'SET ROLE neuroai' -f - neuroai
# DIQQAT: zaxira shu serverning oʻz diskida — muhim nusxani serverdan tashqariga ham koʻchiring.
set -euo pipefail
umask 077
DIR=/srv/_backups/neuroai
KEEP="${KEEP:-7}"
install -d -m 700 "$DIR"
OUT="$DIR/neuroai-$(date +%Y%m%d-%H%M%S).sql.gz"
TMP="$OUT.part"
trap 'rm -f "$TMP"' EXIT
sudo -u postgres pg_dump --clean --if-exists --no-owner --no-privileges neuroai | gzip -9 > "$TMP"
gzip -t "$TMP"
mv "$TMP" "$OUT"
trap - EXIT
ls -1t "$DIR"/neuroai-*.sql.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f --
echo "$(date '+%F %T') backup-neuroai: $OUT ($(du -h "$OUT" | cut -f1))"
