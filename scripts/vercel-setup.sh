#!/usr/bin/env bash
# One-time: copies the app's keys from .env.local into the Vercel project, then deploys to production.
# Usage: bash scripts/vercel-setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env.local; set +a

for k in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY YOUTUBE_API_KEY; do
  printf '%s' "${!k}" | npx vercel env add "$k" production --force >/dev/null 2>&1 || printf '%s' "${!k}" | npx vercel env add "$k" production
  echo "set $k"
done

npx vercel deploy --prod --yes 2>&1 | grep -E "Production|Aliased|Error" || true
