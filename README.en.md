[Español](README.md) | **English**

# Resolta

A support ticket app. A client opens an issue, and an agent takes it, replies and solves it.

It has two roles with different permissions, a Node.js API with PostgreSQL and a React front end.

**Try it:** https://resolta-theta.vercel.app

![A ticket in progress, seen by the agent](docs/capturas/detalle-agente.png)

| Agent list | Client tickets on a phone |
|---|---|
| ![Ticket list with the status filter](docs/capturas/lista-agente.png) | ![Ticket list on a phone](docs/capturas/lista-movil.png) |

| Log in | New ticket |
|---|---|
| ![Login screen](docs/capturas/acceso.png) | ![New ticket form](docs/capturas/nuevo-ticket.png) |

![Ticket list in dark mode](docs/capturas/modo-oscuro.png)

## Demo users

| Role | Email | Password |
|---|---|---|
| Client | `cliente@resolta.dev` | `demo1234` |
| Agent | `agente@resolta.dev` | `demo1234` |

The login screen has a button for each one. These are public accounts, so don't type real data.

## What you can do

- **Client:** sign up, open tickets, see your own and reply.
- **Agent:** see every ticket, filter by status, take the unassigned ones, reply, solve and reopen.

Both can search tickets by subject. The agent also sees how many are open, in progress and solved.

The app is in Spanish, Catalan and English, and has light and dark mode. It follows the system mode on the first visit and remembers your choice afterwards. Tickets and replies are not translated.

## Tech stack

- **Front end:** React, TypeScript, Vite and React Router
- **API:** Node.js, Express and TypeScript
- **Database:** PostgreSQL, with hand-written SQL
- **Auth:** JWT and bcrypt
- **Tests:** Jest, Supertest and Playwright
- **Tooling:** Docker Compose and GitHub Actions

## Running it locally

You need Node.js 24 and Docker.

1. Create `backend/.env`:

   ```env
   DATABASE_URL=postgres://resolta:resolta@localhost:5434/resolta
   TEST_DATABASE_URL=postgres://resolta:resolta@localhost:5434/resolta_test
   JWT_SECRET=put-a-long-random-string-here
   FRONTEND_URL=http://localhost:5173
   ```

2. Create `frontend/.env`:

   ```env
   VITE_API_URL=http://localhost:3000/api
   ```

3. From the root folder, start the database and the API:

   ```bash
   docker compose up -d --wait
   cd backend
   npm install
   npm run db:schema
   npm run db:seed
   npm run dev
   ```

   `db:seed` deletes whatever is in the database and creates the demo users and tickets.

4. In another terminal, from the root folder, start the front end:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. Open `http://localhost:5173`.

## Tests

In `backend`, the API tests use a separate database:

```bash
npm run db:schema:test
npm test
```

In `frontend`, the Playwright test follows a ticket from the moment the client opens it until the agent solves it. It needs the demo data (`db:seed`):

```bash
npx playwright install chromium
npm run test:e2e
```

## API

| Method and path | Who | What it does |
|---|---|---|
| `GET /api/health` | Anyone | Checks that the API is up |
| `POST /api/auth/register` | Anyone | Creates a client |
| `POST /api/auth/login` | Anyone | Logs in |
| `GET /api/tickets?status=&search=&page=` | Logged in | Lists the tickets you can see, 12 per page |
| `POST /api/tickets` | Client | Creates a ticket |
| `GET /api/tickets/:id` | Logged in | Returns a ticket with its replies |
| `POST /api/tickets/:id/replies` | Owner or assigned agent | Adds a reply |
| `PATCH /api/tickets/:id/assign` | Agent | Takes an unassigned ticket |
| `PATCH /api/tickets/:id/status` | Assigned agent | Solves or reopens |

## Decisions

**Two agents can't take the same ticket.** Assigning is a single `UPDATE` with the condition `agent_id IS NULL`. If two agents click at once, PostgreSQL lets only one through and the other gets a 409. A test sends both requests together.

**Permissions are checked in the API.** The front end hides the buttons you can't use, but the API checks again. A client who asks for someone else's ticket gets a 404, the same as if it didn't exist.

**The database catches repeated emails.** The column is `UNIQUE`, so two sign-ups at the same time with one email can't create two accounts either.

**`/api/health` doesn't query the database.** This way a periodic check doesn't keep the database awake for no reason.

**Translations use no library.** The texts live in `frontend/src/texts.ts`, one object per language. TypeScript raises an error if one of them is missing a text.

## Known limits

- The login limit (5 failures in 15 minutes) is per email and IP, so it doesn't stop someone who switches IP.
- The token is stored in `localStorage`. An `HttpOnly` cookie would protect it better against malicious scripts.
- `db:schema` creates missing tables but doesn't change existing ones.

The full design is in [docs/diseno.md](docs/diseno.md) (in Spanish).
