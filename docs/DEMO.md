# Five-minute demo script

## Opening

**Say:** "I built this as vertical slices: employees submit requests,
managers decide only on their own team's requests, and admins manage the
organization and see spending."

## Pre-demo checklist

- Run `npm run seed:reset`, start both services with `npm run dev`, and confirm
  the API at `http://localhost:4000` and the client at
  `http://localhost:5173`.
- The reset leaves no expenses and no test data. The dashboard starts at
  **0 today's requests, Rs 0 total, and 0 pending**.
- Keep the three demo accounts ready:
  - `admin@demo.com`
  - `manager@demo.com`
  - `user@demo.com`
- All demo passwords are `password123`.
- Use separate browser profiles or log out between roles to avoid sharing the
  browser's authentication token.

## 1. Admin creates Amit and Riya

Log in as `admin@demo.com`.

Create Amit as a manager:

| Field | Input |
|---|---|
| Name | `Amit` |
| Email | `amit@demo.com` |
| Password | `password123` |
| Role | `Manager` |

Create Riya as a user:

| Field | Input |
|---|---|
| Name | `Riya` |
| Email | `riya@demo.com` |
| Password | `password123` |
| Role | `User` |
| Manager | `Amit` |

**Say:** "The admin creates Amit first, then assigns Riya to Amit."

## 2. Riya submits two requests

Log in as `riya@demo.com`.

| Field | First request | Second request |
|---|---|---|
| Date | Today's date | Today's date |
| Amount | `850` | `430` |
| Category | `Travel` | `Food` |
| Remarks | `taxi to client meeting` | `client lunch` |

**Say:** "The request belongs to Riya from the authenticated session; the
browser cannot choose another owner."

## 3. Amit reviews and decides

Log in as `amit@demo.com`. Approve the `850` Travel request with
`Approved for client travel`. Reject the `430` Food request with
`Please attach the receipt for review`.

**Say:** "Amit sees only Riya's team requests, and rejection requires remarks."

## 4. Riya verifies the decisions

Log in as Riya and show both results:

- `850`, Travel, **approved**
- `430`, Food, **rejected**

## 5. Admin dashboard

Log in as Admin. After Riya's two requests, show that the dashboard reflects
the live data:

- Today's requests: **2**
- Total amount: **Rs 1,280**
- Pending review: **0**

The category table and chart should both show:

| Category | Count | Total |
|---|---:|---:|
| Travel | 1 | Rs 850 |
| Food | 1 | Rs 430 |
| Accommodation | 0 | Rs 0 |
| Office | 0 | Rs 0 |
| Other | 0 | Rs 0 |

**Say:** "The chart uses the same category totals shown in the table."

## 6. Role and ownership checks

With the server running, run:

```sh
bash server/test-roles.sh
```

The script creates temporary users and managers, checks role and ownership
rules, and creates an expense marked `TEST: role script`. At the end, reset
the database:

```sh
npm run seed:reset
```
