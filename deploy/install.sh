#!/usr/bin/env bash
# Memasang backend KompuDoc sebagai layanan systemd (user) di PC ini. Aman dijalankan ulang.
# Variabel opsional: ROOT (default /mnt/ssd/kompudoc), PORT (default 3700), CORS_ORIGIN.
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="${ROOT:-/mnt/ssd/kompudoc}"
APP_DIR="$ROOT/app"
DATA_DIR="$ROOT/data"
BACKUP_DIR="$ROOT/backups"
ENV_DIR="$HOME/.config/kompudoc"
ENV_FILE="$ENV_DIR/backend.env"
UNIT_DIR="$HOME/.config/systemd/user"

mkdir -p "$DATA_DIR" "$BACKUP_DIR" "$ENV_DIR" "$UNIT_DIR"

# Salinan kode khusus produksi (terpisah dari folder kerja agar ganti branch tidak mengganggu layanan)
if [ ! -d "$APP_DIR/.git" ]; then
  git clone --quiet "$SRC" "$APP_DIR"
  git -C "$APP_DIR" remote set-url origin https://github.com/Andrisevtian30/KompuDoc
fi
(cd "$APP_DIR/backend" && npm ci --omit=dev --silent)

# File environment (rahasia, di luar repo). Tidak ditimpa bila sudah ada.
if [ ! -f "$ENV_FILE" ]; then
  umask 077
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
PORT=${PORT:-3700}
HOST=127.0.0.1
TRUST_PROXY=1
DB_FILE=$DATA_DIR/kompudoc.db
BACKUP_DIR=$BACKUP_DIR
CORS_ORIGIN=${CORS_ORIGIN:-https://kompudoc.vercel.app}
ADMIN_EMAIL=admin@kompudoc.local
ADMIN_PASSWORD=$(head -c 24 /dev/urandom | base64 | tr -d '/+=' | head -c 24)
ENV
  echo "Dibuat: $ENV_FILE (berisi ADMIN_PASSWORD, jangan dibagikan)"
fi

for f in kompudoc.service kompudoc-backup.service kompudoc-backup.timer; do
  sed -e "s#__APP_DIR__#$APP_DIR#g" -e "s#__DATA_DIR__#$DATA_DIR#g" "$SRC/deploy/$f" > "$UNIT_DIR/$f"
done
systemctl --user daemon-reload
systemctl --user enable --now kompudoc.service kompudoc-backup.timer
echo "Layanan aktif. Cek: systemctl --user status kompudoc  |  curl http://127.0.0.1:${PORT:-3700}/api/health"
