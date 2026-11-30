# Expense Management System

A role-based expense app: employees submit and track requests, managers review
their team's requests, and admins manage users and spending insights.
Its three roles are `user`, `manager`, and `admin`; it does not process payments.

## Stack

- **React + Vite** - a small single-page UI with a fast local development server.
- **Express** - a straightforward JSON API with role-protected routes.
- **SQLite (`better-sqlite3`)** - a local, zero-service database suited to this demo.
- **JWT** - stateless authentication tokens with role claims and an 8-hour lifetime.
- **bcryptjs** - hashes account passwords before they are stored.

## Setup and run

From the repository root on a clean clone:

```sh
npm ci
npm ci --prefix server
npm ci --prefix client
```

Copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`;
Git Bash: `cp .env.example .env`) and set `JWT_SECRET` to a strong local
secret. `PORT` defaults to `4000`.

For a clean start without demo accounts, **skip seeding** and run:

```sh
npm run dev
```

The API is at `http://localhost:4000`; Vite serves the client at
`http://localhost:5173`. Open `/register` to create your own employee account,
then log in. Public sign-up always creates a `user` with no manager assigned;
an admin must assign one before a manager can review that user's requests.
Admin and manager accounts cannot be created through public sign-up.

`npm run seed` is optional and idempotent: it creates only the admin, manager,
and user demo accounts, without clearing existing data or creating expenses.

Before a clean demo or after running the role test, use `npm run seed:reset`.
This prints a warning, deletes all users and expenses, and recreates only the
three demo accounts below. This reset cannot preserve existing database data.

## CI and DockerHub

The GitHub Actions workflow has three jobs:

- `build-and-test` installs dependencies, checks server syntax, builds the
  client, and runs client lint on pull requests and pushes to `main`.
- `docker-build-push` builds and publishes the combined frontend/backend image
  to DockerHub with `latest` and commit-SHA tags on pushes to `main`.
- `deploy-aws` deploys the commit-SHA image to the production EC2 environment
  over SSH, then checks the public health endpoint.

Add these GitHub Actions secrets:

- `DOCKERHUB_USERNAME` - your DockerHub username.
- `DOCKERHUB_TOKEN` - a DockerHub access token with permission to push images.
- `EC2_HOST` - the EC2 public DNS name or IP address.
- `EC2_USER` - the SSH login user on the instance.
- `EC2_SSH_KEY` - the private SSH key for that user.
- `EC2_KNOWN_HOSTS` - optional pinned SSH known-hosts entry; if omitted, the
  workflow obtains the host key with `ssh-keyscan`.

The root `Dockerfile` bundles the client and server into one image; Express
serves the built client on the same origin as the API. Run the published image
with a runtime JWT secret and a persistent SQLite volume:

```sh
docker run -d --name expense-management-system \
  -p 4000:4000 \
  -e JWT_SECRET="<your-strong-secret>" \
  -v expense-data:/data \
  your-dockerhub-username/expense-management-system:latest
```

Open `http://localhost:4000`. The database is stored at `/data/expenses.db`
inside the container and persists in the named volume.

Production deployment is a single EC2 instance deployment with SQLite in a
Docker volume, served over plain HTTP. If a deployment's health check fails,
the workflow rolls back to the previous image only. See
[docs/aws-deployment.md](docs/aws-deployment.md) for instance setup and manual
rollback instructions.

## Demo accounts

These accounts are created by `npm run seed` and `npm run seed:reset`. All use the password
`password123`.

| Email | Role | Password |
|---|---|---|
| `admin@demo.com` | Admin | `password123` |
| `manager@demo.com` | Manager | `password123` |
| `user@demo.com` | User | `password123` |

## API endpoints

All protected routes require `Authorization: Bearer <token>`. Expense filters
use `from`, `to`, and `category`; the employee list also accepts `status`.

| Method | Path | Role | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/register` | Public | Create an employee account |
| `POST` | `/api/login` | Public | Authenticate and receive a JWT |
| `POST` | `/api/expenses` | User | Create a pending expense |
| `GET` | `/api/expenses/mine` | User | List the caller's expenses and filters |
| `GET` | `/api/expenses/check-duplicate` | User | Warn about a matching date and amount |
| `PUT` | `/api/expenses/:id` | User | Edit an owned pending expense |
| `DELETE` | `/api/expenses/:id` | User | Withdraw an owned pending expense |
| `GET` | `/api/expenses/pending` | Manager | List pending requests for the manager's team |
| `PATCH` | `/api/expenses/:id/decision` | Manager | Approve or reject a team request |
| `POST` | `/api/users` | Admin | Create a user or manager |
| `GET` | `/api/users` | Admin | List users and their managers |
| `GET` | `/api/managers` | Admin | List managers for assignment |
| `PATCH` | `/api/users/:id` | Admin | Edit employee/manager profiles or admin email/password |
| `DELETE` | `/api/users/:id` | Admin | Delete a non-admin account and related records |
| `PATCH` | `/api/users/:id/manager` | Admin | Change an employee's manager |
| `GET` | `/api/insights` | Admin | Get headline, category, and status totals |
| `GET` | `/api/insights/ai-summary` | Admin | Summarize computed spending facts with Groq |
| `GET` | `/api/admin/ping` | Admin | Role-check smoke endpoint |
| `GET` | `/api/manager/ping` | Manager | Role-check smoke endpoint |
| `GET` | `/api/user/ping` | User | Role-check smoke endpoint |

## Data model

- **`users`**: `id`, `name`, `email`, `password_hash`, `role`
  (`admin`, `manager`, or `user`), and nullable `manager_id` (self-reference
  to the assigned manager).
- **`expenses`**: `id`, `user_id`, `date`, `amount`, `category`, `remarks`,
  `status` (`pending`, `approved`, or `rejected`), `manager_remarks`,
  `decided_by`, `decided_at`, and `created_at`.

Categories are Travel, Food, Accommodation, Office, and Other. Expense dates
are `YYYY-MM-DD`; `todayCount` uses IST day boundaries. The current future-date
validation compares against the server's local date, so run the server with
an IST local timezone to keep that check aligned with the business-day
assumption.

## Features

### Done

- **Must** - role-based sign-in; employees create, filter, edit, withdraw, and
  view their expenses; managers see only their team's pending requests and
  can approve or reject them; public sign-up creates employee-only accounts;
  ownership and input checks protect the API.
- **Should** - admins create and edit user/manager accounts and update admin
  email/password; only non-admin accounts can be deleted. Deleting an employee
  removes their expenses, and deleting a manager unassigns employees.
  Dashboards show totals by day, category, and
  status with a category chart; filters and duplicate warnings support review.
- **AI spending summary** - admins can request an AI summary of computed
  spending aggregates and sanitized flagged-request details. Only these facts
  are sent to Groq; names, emails, remarks, and password data are excluded.
  Configure `GROQ_API_KEY` and `GROQ_MODEL` in `.env`. Missing configuration
  returns HTTP 503; an upstream error or timeout returns HTTP 502; requests
  within the 10-second server-wide cooldown return HTTP 429. For containers,
  inject these values at runtime; they are never built into the image.
- **Could** - repeatable demo data and a curl-based role/ownership regression
  script.

### Next steps

Receipt upload; multi-level approval; email notifications; audit-log UI; CSV
export; automated tests in a test framework; PostgreSQL; Docker; CI.

## Assumptions and trade-offs

- Each employee has one manager, assigned by an admin; approvals are
  single-level.
- The app uses one currency (INR) and does not make real payments.
- The business-day assumption is IST. Insights explicitly use IST day
  boundaries; future-date validation currently uses the server-local date.
- SQLite is simple to run locally, but is not intended for high-concurrency
  production workloads.
- JWTs are kept in `localStorage` for this minimal demo. A production app
  should consider `httpOnly` cookies, token revocation, and stronger
  cross-site scripting protections.
- Styling is intentionally minimal. Role and ownership checks are exercised
  by a shell script rather than a full automated test framework.

## Role and ownership checks

Run the API first, then use **Git Bash** from the repository root:

```sh
bash server/test-roles.sh
```

The script uses curl and the seeded accounts, prints a result for each check,
and exits non-zero if any check fails. It creates temporary second manager and
user accounts and approves an expense marked `TEST: role script`. Afterwards,
run `npm run seed:reset` to clear test data and restore the minimal demo
accounts.

See [docs/DEMO.md](docs/DEMO.md) for a timed walkthrough.
