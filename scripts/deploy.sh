#!/usr/bin/env bash
# Compila e publica no Cloudflare Pages (projeto: marvel-vs-dc-arcade).
# Precisa de: CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN (permissão Account > Cloudflare Pages > Edit).
# Nas sessões cloud do Claude o token é injetado pelo proxy; basta exportar CLOUDFLARE_API_TOKEN=proxy-injected.
set -euo pipefail
PROJECT=marvel-vs-dc-arcade
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
npm run build
python3 scripts/mkworker.py dist /tmp/_worker.js
curl -sf -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$PROJECT/deployments" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  --form-string 'manifest={}' --form-string 'branch=main' \
  -F "_worker.js=@/tmp/_worker.js;filename=_worker.js;type=application/javascript+module" \
  | python3 -c "import json,sys;d=json.load(sys.stdin);print('ok' if d['success'] else d['errors'], (d.get('result') or {}).get('url'))"
