#!/usr/bin/env bash
# Simple test script to validate rate limiting behavior locally
# Usage: ./scripts/run_rate_limit_tests.sh [BASE_URL] [GUEST_COUNT] [AUTH_COUNT]
# Example: ./scripts/run_rate_limit_tests.sh http://localhost:3001 30 220

set -euo pipefail

BASE_URL=${1:-http://localhost:5000}
GUEST_COUNT=${2:-260}
AUTH_COUNT=${3:-500}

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
  sleep 0.01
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
  sleep 0.01
done
echo "Auth results: 200=$A_OK, 429=$A_429, other=$A_OTHER"

echo "\n4) Alert Limiter loop: 15 requests to /api/setAlert (limit: 10/hr)"
ALERT_OK=0; ALERT_429=0; ALERT_OTHER=0
for i in $(seq 1 15); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"city":"Hanoi", "threshold":30, "email":"'"$EMAIL"'"}' \
    "$BASE_URL/api/setAlert") || CODE=000
  if [ "$CODE" = "200" ]; then ALERT_OK=$((ALERT_OK+1)); fi
  if [ "$CODE" = "429" ]; then ALERT_429=$((ALERT_429+1)); fi
  if [ "$CODE" != "200" -a "$CODE" != "429" ]; then ALERT_OTHER=$((ALERT_OTHER+1)); fi
  printf "%3d: %s\n" "$i" "$CODE"
  sleep 0.01
done
echo "Alert Limiter results: 200=$ALERT_OK, 429=$ALERT_429, other=$ALERT_OTHER"

echo "\n5) Auth Limiter loop: 20 failed login requests to /api/auth/login (limit: 15/15min)"
LOGIN_OK=0; LOGIN_429=0; LOGIN_OTHER=0
for i in $(seq 1 20); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "Content-Type: application/json" \
    -d '{"email":"'"$EMAIL"'","password":"wrongpassword"}' \
    "$BASE_URL/api/auth/login") || CODE=000
  if [ "$CODE" = "200" ]; then LOGIN_OK=$((LOGIN_OK+1)); fi # Should not happen
  if [ "$CODE" = "429" ]; then LOGIN_429=$((LOGIN_429+1)); fi
  if [ "$CODE" != "200" -a "$CODE" != "429" ]; then LOGIN_OTHER=$((LOGIN_OTHER+1)); fi # Expect 400/401 initially
  printf "%3d: %s\n" "$i" "$CODE"
  sleep 0.01
done
echo "Auth Limiter results: 200=$LOGIN_OK, 429=$LOGIN_429, other=$LOGIN_OTHER (Note: 'other' codes like 400/401 are expected for failed logins)"

echo "\n6) Quick checks: cache-stats and health endpoints"
echo "GET $BASE_URL/api/cache-stats ->"
curl -s "$BASE_URL/api/cache-stats" | head -c 400; echo
echo "\nGET $BASE_URL/api/health ->"
curl -s "$BASE_URL/api/health" | head -c 400; echo

echo -e "\nDone. Interpretations:"
echo "- Guest requests should start hitting 429 (Too Many Requests) when they exceed the 'guestWeatherLimiter' (default: 250 requests per 15 minutes)."
echo "- Authenticated requests have a higher limit ('authenticatedLimiter', default: 1000 requests per 15 minutes) and should not be blocked by the guest limiter."
echo "- Alert creation has a strict limit of 10 requests per hour."
echo "- Login/Register attempts are limited to 15 per 15 minutes to prevent brute-forcing."
echo "- If you see unexpected 429 errors, consider restarting the server to reset the rate limit counters."


exit 0
