#!/usr/bin/env bash
# Menarik kode terbaru ke salinan produksi lalu me-restart layanan.
set -euo pipefail
APP_DIR="${APP_DIR:-/mnt/ssd/kompudoc/app}"
git -C "$APP_DIR" pull --ff-only
(cd "$APP_DIR/backend" && npm ci --omit=dev --silent)
systemctl --user restart kompudoc.service
sleep 2
curl -fsS "http://127.0.0.1:${PORT:-3100}/api/health" && echo " <- sehat"
