# Five-minute demo script

## Opening: what I built and in what order

Start with the user expense flow (`aa5dcc9`), then team-scoped manager
decisions (`7b6b68d`), then admin user management and insights (`54993c6`).
After that I added validation and route checks (`364b344`), categories and
filters (`cf1a33e`), edit/withdraw (`26bdd2d`), manager reassignment and
analytics (`1de1b08`, `26ef08b`), duplicate warnings (`735f4fc`), and finally
the role script and repeatable demo seed (`3541139`, `5b230ad`). The manager
dropdown refresh fix is `3b76083`.

**Say:** "I built this as vertical slices: employees submit requests,
managers decide only on their own team's requests, and admins manage the
organization and see the spend."

## Pre-demo checklist

- From the repository root, run `npm run seed:demo` **before** the demo. This
  wipes the local users and expenses, then creates the eight accounts and
  twenty sample expenses.
- Set up `.env` with a local `JWT_SECRET`, then start both services with
  `npm run dev`. Confirm the API at port `4000` and client at port `5173`.
- Keep the Admin, User, and Manager logins handy. Separate browser profiles
  avoid sharing the same `localStorage` token; otherwise log out before
  switching roles.
- Have Git Bash open at the repository root and keep the role-test and
  validation curl commands below ready.

## Walkthrough

### 1. Admin creates Amit and Riya (about 1 minute)

Log in at `http://localhost:5173` as `admin@demo.com` /
`password123`.

In **Create user**, first enter:

| Field | Input |
|---|---|
| Name | `Amit` |
| Email | `amit@demo.com` |
| Password | `password123` |
| Role | `Manager` |

Click **Create user**. Then create Riya:

| Field | Input |
|---|---|
| Name | `Riya` |
| Email | `riya@demo.com` |
| Password | `password123` |
| Role | `User` |
| Manager | `Amit` |

**Say:** "The admin creates the manager first, then assigns the employee to
that manager. The manager assignment is stored on the employee."

### 2. Riya submits two requests (about 1 minute)

Log out and sign in as `riya@demo.com` / `password123`. Submit:

| Field | First request | Second request |
|---|---|---|
| Date | Today's date (for this run: `2026-11-30`) | Today's date (for this run: `2026-11-30`) |
| Amount | `850` | `430` |
| Category | `Travel` | `Food` |
| Remarks | `taxi to client meeting` | `client lunch` |

**Say:** "The request is saved as pending under Riya's authenticated account;
the browser does not choose the owner."

### 3. Amit reviews and decides (about 1 minute)

Log out and sign in as `amit@demo.com` / `password123`. Confirm both Riya
requests appear in the pending list. For the `850` Travel request, enter
`Approved for client travel` in the remarks field and click **Approve**.
For the `430` Food request, enter
`Please attach the receipt for review` and click **Reject**.

**Say:** "Amit sees Riya's requests because she belongs to his team. The
decision records the manager and remarks; rejection requires a reason."

### 4. Riya verifies the result (about 30 seconds)

Sign back in as Riya and show the table:

- `850`, Travel, `taxi to client meeting` — **approved**,
  `Approved for client travel`
- `430`, Food, `client lunch` — **rejected**,
  `Please attach the receipt for review`

**Say:** "Employees can see the final status and the manager's decision
remarks."

### 5. Admin dashboard and chart (about 45 seconds)

Sign back in as Admin. After the two requests have been submitted, the
headline figures should be **3 today's requests**, **INR 7,175 total**, and
**7 pending**. The baseline seed contains 20 expenses; Riya's two add INR
1,280 and two requests created today.

Show that the category table and chart use the same totals:

| Category | Count | Total |
|---|---:|---:|
| Travel | 5 | INR 1,515 |
| Food | 6 | INR 1,350 |
| Accommodation | 4 | INR 3,520 |
| Office | 4 | INR 570 |
| Other | 3 | INR 220 |

The status table should show pending **7 / INR 1,590**, approved
**9 / INR 2,995**, and rejected **6 / INR 2,590** (count / total).

**Say:** "The chart is driven by the same category aggregate shown in the
table. The dashboard's day count uses IST day boundaries."

### 6. Role block and invalid input (about 1 minute)

In Git Bash, with the server running and the demo database seeded, run:

```sh
bash server/test-roles.sh
```

**Say:** "This checks protected routes, wrong roles, team ownership, and
pending-only changes. Each check prints PASS or FAIL."

The script creates and approves a marked test expense. It mutates the demo
database, so reseed afterwards with `npm run seed:demo` if you want to restore
the clean starting data.

For a quick live validation example, use the seeded `user@demo.com` account.
These Git Bash commands use the server's local date and expect HTTP 400 for
each invalid request:

```sh
BASE=http://localhost:4000
TODAY=$(node -e 'const d=new Date(); console.log([d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")).join("-"))')
FUTURE=$(node -e 'const d=new Date(); d.setDate(d.getDate()+1); console.log([d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")).join("-"))')
TOKEN=$(curl -sS -X POST "$BASE/api/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@demo.com","password":"password123"}' |
  node -e 'let s=""; process.stdin.on("data", c => s += c); process.stdin.on("end", () => process.stdout.write(JSON.parse(s).token))')

curl -i -sS -X POST "$BASE/api/expenses" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"date\":\"$TODAY\",\"amount\":0,\"category\":\"Travel\",\"remarks\":\"bad amount\"}"

curl -i -sS -X POST "$BASE/api/expenses" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"date\":\"$FUTURE\",\"amount\":50,\"category\":\"Travel\",\"remarks\":\"future date\"}"

curl -i -sS -X POST "$BASE/api/expenses" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"date\":\"$TODAY\",\"amount\":50,\"category\":\"Travel\",\"remarks\":\"   \"}"
```

### 7. Close: assumptions, trade-offs, next steps (about 30 seconds)

**Say:** "The current assumptions are one admin-assigned manager per employee,
one currency (INR), single-level approval, and no real payments. Insights use
IST day boundaries; the server's future-date check uses its local date, so the
server should run in IST for consistent business-day behavior."

"SQLite keeps setup simple but is not for high-concurrency production use.
JWT in `localStorage` and minimal styling are deliberate demo trade-offs."

"Next steps are receipt upload, multi-level approval, email notifications,
audit-log UI, CSV export, a full automated test suite, PostgreSQL, Docker, and
CI."
