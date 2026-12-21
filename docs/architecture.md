# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep route components in `octofit-tracker/frontend/src/components`; use the shared `getJson` API client for every capability and render loading, empty, and accessible error states within each view. Keep presentation code separate from Mongoose and Express concerns.
- Logic tier decision: Keep HTTP validation and status handling in `octofit-tracker/backend/src/routes/api.ts`, and put reusable data access and aggregation behavior in `octofit-tracker/backend/src/services/octofitService.ts`. Return deliberate 4xx responses for invalid input or missing resources; do not expose casting or database errors as 500 responses.
- Data tier decision: Add required Mongoose fields and defaults for `User`, `Team`, `Activity`, and `Workout` before implementing dependent routes. Preserve user, team, and member ObjectId relationships. Keep the seed script idempotent so it updates known demo records without deleting application data or changing unrelated records.
- Activity tracking approach: Validate the submitted `userId`, `teamId`, `type`, and `minutes` before database writes; verify that both IDs are valid ObjectIds and reference existing records. Store `user`, `team`, `type`, `minutes`, computed positive `points`, and `occurredAt`, then support list and create responses through the existing API shape.
- Team management approach: Require `name` and `mascot`, default `members` to an empty array, and preserve submitted member ObjectIds. Reject missing names with `400` and expose both created and listed teams in the same response shape.
- Leaderboard approach: Aggregate stored activity `points` by team, sum totals, sort descending, and assign 1-based ranks. Return `teamName`, `totalPoints`, and `rank` only.
- Workout suggestions approach: Find the user by decoded email and return `404` when it has no match. Use the user's fitness goal and recent activity type/focus to select matching workouts, and include a human-readable reason describing why the first suggestion matches. If no workout matches, return a deliberate 4xx or an empty suggestions list only as covered by the contract.

## Test plan

Implement in dependency order and run the narrowest relevant suite after each tier:

1. Data tier:
   - Command: `npm run test:data --prefix octofit-tracker/backend`
   - Covers Mongoose validation and the idempotent seed contract.
   - A failure in the four schema cases means required fields, defaults, or ObjectId relationships are incomplete; an idempotency failure means demo upserts or team membership cleanup must be corrected.

2. API logic tier:
   - Command: `npm run test:api --prefix octofit-tracker/backend`
   - Covers activity and team validation, leaderboard aggregation, and workout lookup.
   - `501` failures mean a service stub is still incomplete. Empty leaderboard data means aggregation/ranking is missing. A workout failure means user lookup or focus/reason matching needs correction.

3. Presentation tier:
   - Command: `npm test --prefix octofit-tracker/frontend`
   - Covers API rendering, the `/workouts` user-specific request, and loading, empty, and accessible error states for every route.
   - Run this only after the API contract is stable because all 15 frontend cases mock API responses and require each route and response shape to be wired.

4. Backend build:
   - Command: `npm run build --prefix octofit-tracker/backend`
   - Verifies TypeScript and route/service types after the data and API implementation.

5. Frontend build:
   - Command: `npm run build --prefix octofit-tracker/frontend`
   - Verifies React/TypeScript types and a production Vite build after all views use the API client safely.

Do not continue to the frontend implementation while data or API contract failures remain. After the focused suites pass, run both builds as the final verification.
