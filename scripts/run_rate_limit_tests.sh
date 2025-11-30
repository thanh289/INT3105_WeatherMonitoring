#!/usr/bin/env bash
# Simple test script to validate rate limiting behavior locally
# Usage: ./scripts/run_rate_limit_tests.sh [BASE_URL] [GUEST_COUNT] [AUTH_COUNT]
# Example: ./scripts/run_rate_limit_tests.sh http://localhost:3001 30 220

set -euo pipefail

BASE_URL=${1:-http://localhost:5000}
GUEST_COUNT=${2:-30}
AUTH_COUNT=${3:-220}

echo "Base URL: $BASE_URL"

TS=$(date +%s)
EMAIL="test+${TS}@example.com"
PASSWORD="Password123!"

echo "\n1) Registering test user: $EMAIL"
REG=$(curl -s -X POST -H "Content-Type: application/json" \
  -d '{"email":"'"$EMAIL"'","password":"'"$PASSWORD"'","name":"RateLimit Test"}' \
  "$BASE_URL/api/auth/register")

echo "Register response: $(echo "$REG" | head -c 200)"

TOKEN=$(echo "$REG" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p' || true)
if [ -z "${TOKEN}" ]; then
  echo "\nERROR: Failed to obtain token from /api/auth/register. Response above. Aborting." >&2
  exit 1
fi

echo "Token obtained (truncated): ${TOKEN:0:24}..."

echo "\n2) Guest loop: $GUEST_COUNT requests to /api/weather/Hanoi"
G_OK=0; G_429=0; G_OTHER=0
for i in $(seq 1 $GUEST_COUNT); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/weather/Hanoi") || CODE=000
  if [ "$CODE" = "200" ]; then G_OK=$((G_OK+1)); fi
  if [ "$CODE" = "429" ]; then G_429=$((G_429+1)); fi
  if [ "$CODE" != "200" -a "$CODE" != "429" ]; then G_OTHER=$((G_OTHER+1)); fi
  printf "%3d: %s\n" "$i" "$CODE"
  sleep 0.05
done
echo "Guest results: 200=$G_OK, 429=$G_429, other=$G_OTHER"

echo "\n3) Authenticated loop: $AUTH_COUNT requests to /api/weather/Hanoi (Authorization: Bearer <token>)"
A_OK=0; A_429=0; A_OTHER=0
for i in $(seq 1 $AUTH_COUNT); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/weather/Hanoi") || CODE=000
  if [ "$CODE" = "200" ]; then A_OK=$((A_OK+1)); fi
  if [ "$CODE" = "429" ]; then A_429=$((A_429+1)); fi
  if [ "$CODE" != "200" -a "$CODE" != "429" ]; then A_OTHER=$((A_OTHER+1)); fi
  if [ $((i % 20)) -eq 0 ]; then printf "%3d requests done (OK=%d,429=%d)\n" "$i" "$A_OK" "$A_429"; fi
  sleep 0.02
done
echo "Auth results: 200=$A_OK, 429=$A_429, other=$A_OTHER"

echo "\n4) Quick checks: cache-stats and health endpoints"
echo "GET $BASE_URL/api/cache-stats ->"
curl -s "$BASE_URL/api/cache-stats" | head -c 400; echo
echo "\nGET $BASE_URL/api/health ->"
curl -s "$BASE_URL/api/health" | head -c 400; echo

echo "\nDone. Interpretations:\n- Guest should start hitting 429 around the guest limit (default 20).\n- Authenticated requests should NOT be blocked by generalLimiter (we skip auth in general limiter). If you still see 429s for auth, consider restarting the server to reset in-memory counters or check other limiters (authLimiter only applies to /api/auth/*).\n"

exit 0
