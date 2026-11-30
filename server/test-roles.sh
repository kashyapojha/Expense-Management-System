#!/usr/bin/env bash

set -uo pipefail

BASE=http://localhost:4000
failures=0
HTTP_STATUS=
HTTP_BODY=

request() {
  local method=$1
  local path=$2
  local body=${3-}
  local token=${4-}
  local response
  local -a args

  args=(-sS --max-time 15 -X "$method" -H "Content-Type: application/json")
  if [[ -n "$token" ]]; then
    args+=(-H "Authorization: Bearer $token")
  fi
  if [[ -n "$body" ]]; then
    args+=(--data-raw "$body")
  fi

  if ! response=$(curl "${args[@]}" -w $'\n%{http_code}' "$BASE$path" 2>/dev/null); then
    response=$'\n000'
  fi
  HTTP_STATUS=${response##*$'\n'}
  HTTP_BODY=${response%$'\n'*}
}

check_status() {
  local label=$1
  local expected=$2
  if [[ "$HTTP_STATUS" == "$expected" ]]; then
    printf 'PASS %s (HTTP %s)\n' "$label" "$HTTP_STATUS"
  else
    printf 'FAIL %s (expected HTTP %s, got %s)\n' "$label" "$expected" "$HTTP_STATUS"
    failures=$((failures + 1))
  fi
}

json_field() {
  local field=$1
  local json=$2
  printf '%s' "$json" | node -e '
    let input = "";
    process.stdin.on("data", (chunk) => { input += chunk; });
    process.stdin.on("end", () => {
      try {
        const value = JSON.parse(input)[process.argv[1]];
        if (value !== undefined && value !== null) process.stdout.write(String(value));
      } catch {
        process.exitCode = 1;
      }
    });
  ' "$field"
}

TODAY=$(node -e '
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  process.stdout.write(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
')
FUTURE_DATE=$(node -e '
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const pad = (value) => String(value).padStart(2, "0");
  process.stdout.write(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
')

request GET /api/expenses/mine
check_status "Protected route without token" 401

request POST /api/login '{"email":"user@demo.com","password":"wrong-password"}'
check_status "Wrong password login" 401

request POST /api/login '{"email":"admin@demo.com","password":"password123"}'
check_status "Admin demo login" 200
ADMIN_TOKEN=$(json_field token "$HTTP_BODY")

TIMESTAMP=$(node -e 'process.stdout.write(`${Date.now()}`)')
TMP_MANAGER_EMAIL="tmp-mgr-${TIMESTAMP}@test.com"
TMP_USER_EMAIL="tmp-user-${TIMESTAMP}@test.com"

request POST /api/users "{\"name\":\"Temporary Manager\",\"email\":\"$TMP_MANAGER_EMAIL\",\"password\":\"password123\",\"role\":\"manager\",\"manager_id\":null}" "$ADMIN_TOKEN"
check_status "Admin creates temporary manager" 201
TMP_MANAGER_ID=$(json_field id "$HTTP_BODY")
if [[ -z "$TMP_MANAGER_ID" ]]; then
  printf 'FAIL Temporary manager has an id\n'
  failures=$((failures + 1))
fi

request POST /api/users "{\"name\":\"Temporary User\",\"email\":\"$TMP_USER_EMAIL\",\"password\":\"password123\",\"role\":\"user\",\"manager_id\":$TMP_MANAGER_ID}" "$ADMIN_TOKEN"
check_status "Admin creates temporary user assigned to temporary manager" 201
TMP_USER_ID=$(json_field id "$HTTP_BODY")
if [[ -z "$TMP_USER_ID" ]]; then
  printf 'FAIL Temporary user has an id\n'
  failures=$((failures + 1))
fi

request POST /api/login "{\"email\":\"$TMP_MANAGER_EMAIL\",\"password\":\"password123\"}"
check_status "Temporary manager login" 200
TMP_MANAGER_TOKEN=$(json_field token "$HTTP_BODY")

request POST /api/login "{\"email\":\"$TMP_USER_EMAIL\",\"password\":\"password123\"}"
check_status "Temporary user login" 200
TMP_USER_TOKEN=$(json_field token "$HTTP_BODY")

request POST /api/login '{"email":"manager@demo.com","password":"password123"}'
check_status "Manager demo login" 200
MANAGER_TOKEN=$(json_field token "$HTTP_BODY")

request POST /api/login '{"email":"user@demo.com","password":"password123"}'
check_status "User demo login" 200
USER_TOKEN=$(json_field token "$HTTP_BODY")

request GET /api/expenses/pending "" "$USER_TOKEN"
check_status "User cannot view pending manager requests" 403

request GET /api/insights "" "$USER_TOKEN"
check_status "User cannot view insights" 403

request GET /api/insights "" "$MANAGER_TOKEN"
check_status "Manager cannot view insights" 403

request POST /api/expenses "{\"date\":\"$TODAY\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"Manager role check\"}" "$MANAGER_TOKEN"
check_status "Manager cannot create an expense" 403

request POST /api/expenses "{\"date\":\"$TODAY\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"TEST: role script\"}" "$USER_TOKEN"
check_status "User creates a test expense" 201
EXPENSE_ID=$(json_field id "$HTTP_BODY")
if [[ -z "$EXPENSE_ID" ]]; then
  printf 'FAIL Created test expense has an id\n'
  failures=$((failures + 1))
fi

request POST /api/expenses "{\"date\":\"$TODAY\",\"amount\":0,\"category\":\"Other\",\"remarks\":\"Invalid amount\"}" "$USER_TOKEN"
check_status "Amount zero is rejected" 400

request POST /api/expenses "{\"date\":\"$FUTURE_DATE\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"Future date\"}" "$USER_TOKEN"
check_status "Future date is rejected" 400

request POST /api/expenses "{\"date\":\"$TODAY\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"   \"}" "$USER_TOKEN"
check_status "Empty remarks are rejected" 400

if [[ -n "$EXPENSE_ID" ]]; then
  request PATCH "/api/expenses/$EXPENSE_ID/decision" '{"decision":"approved","remarks":""}' "$TMP_MANAGER_TOKEN"
  check_status "Other team's manager cannot decide the expense" 403

  request PATCH "/api/expenses/$EXPENSE_ID/decision" '{"decision":"approved","remarks":""}' "$MANAGER_TOKEN"
  check_status "Owning manager approves the expense" 200

  request PATCH "/api/expenses/$EXPENSE_ID/decision" '{"decision":"approved","remarks":""}' "$MANAGER_TOKEN"
  check_status "Second decision is rejected" 400

  request PUT "/api/expenses/$EXPENSE_ID" "{\"date\":\"$TODAY\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"Wrong user edit\"}" "$TMP_USER_TOKEN"
  check_status "Other user cannot edit the expense" 403

  request DELETE "/api/expenses/$EXPENSE_ID" "" "$TMP_USER_TOKEN"
  check_status "Other user cannot withdraw the expense" 403

  request PUT "/api/expenses/$EXPENSE_ID" "{\"date\":\"$TODAY\",\"amount\":12.34,\"category\":\"Other\",\"remarks\":\"Approved edit\"}" "$USER_TOKEN"
  check_status "User cannot edit an approved expense" 400
else
  printf 'FAIL Remaining ownership checks skipped because expense creation failed\n'
  failures=$((failures + 1))
fi

if [[ "$failures" -ne 0 ]]; then
  printf 'FAIL %s check(s) failed\n' "$failures"
  printf 'Run npm run seed:reset to clear test data\n'
  exit 1
fi

printf 'PASS All role and ownership checks passed. Test expense id: %s\n' "$EXPENSE_ID"
printf 'Run npm run seed:reset to clear test data\n'
