# FoodBridge

A solo-built surplus food donation platform (EJP-14, Team C) built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas + Mongoose**, **Better Auth**, and **Zod**, enhanced with two bounded, optional AI agents.

**Live demo:** <https://foodbridge-indol.vercel.app>  
**Figma design:** <https://www.figma.com/design/GoWxWi12FvbOTLvW8A7PCM/food_bridge?node-id=0-1&t=azh3dYZb2ykvebXt-1>

## Goal

Donors post surplus food with strict expiry and pickup deadlines, verified charities atomically claim eligible food, and volunteers complete pickup and delivery. Two bounded AI agents assist with drafting descriptions and explaining top verified matches—without ever taking autonomous actions or judging food safety.

## Non-Negotiable Rules

1. **Expired food can never be claimed** (`expiresAt <= now` is always rejected server-side).
2. **Only verified charities can claim** (enforced server-side before and inside the claim query).
3. **One listing gets one successful claim**, even under concurrent requests (single atomic MongoDB `findOneAndUpdate`).
4. **AI never publishes, claims, assigns, or judges food safety.**
5. **The app works fully with AI turned off** (`AI_AGENTS_ENABLED=false`).

## Architecture & Tech Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS + custom CSS design tokens |
| Database | MongoDB Atlas + Mongoose |
| Auth | Better Auth (`@better-auth/mongo-adapter`) |
| Validation | Zod |
| AI Gateway | OpenRouter free router (optional Groq/NVIDIA/Gemini/Ollama backup) |
| Testing | Node.js built-in test runner (`node --conditions=react-server --import tsx --test`) |
| Deploy | Vercel |

### Key Routes

- **Public & Auth:** `/`, `/login`, `/register`, `/api/auth/[...all]`
- **Donor:** `/dashboard/donor`, `/dashboard/donor/listings/new`, `/dashboard/donor/listings/[id]/edit`, `GET`/`POST /api/listings`, `GET`/`PATCH /api/listings/[id]`
- **Charity:** `/dashboard/charity`, `GET /api/listings/available`, `POST /api/listings/[id]/claim`, `POST /api/organizations`
- **Volunteer:** `/dashboard/volunteer`, `GET /api/deliveries`, `PATCH /api/deliveries/[id]`
- **Admin:** `/dashboard/admin`, `GET`/`POST /api/admin/organizations`, `GET`/`POST /api/deliveries`, `GET /api/impact`
- **Bounded AI Agents:** `POST /api/agents/listing-draft`, `POST /api/agents/charity-match`

## Database Design

| Collection | Main Fields |
| --- | --- |
| `user` | `name`, `email`, `role` (`admin \| donor \| charity \| volunteer`), `organizationId` |
| `organizations` | `slug`, `name`, `type` (`donor \| charity`), `verified`, `capacity`, `lat`, `lng`, `pickupLeadMinutes` |
| `listings` | `donorId`, `title`, `description`, `category`, `servings`, `expiresAt`, `pickupDeadline`, `lat`, `lng`, `status`, `claimedBy`, `claimedAt` |
| `deliveries` | `listingId` (unique), `charityId`, `volunteerId`, `status` (`assigned \| picked_up \| delivered`), `deliveredServings` |
| `aiusages` | `key` (`user:<id>:<date>` or `global:<date>`), `count`, `expiresAt` (TTL index) |

Listing status flow: `draft → available → claimed → picked_up → delivered`. All timestamps are stored in **UTC** and displayed in **Asia/Dhaka (+06:00)**.

## Bounded AI Agents & Fallback

Both agents run through `src/lib/ai/gateway.ts`, `src/lib/ai/agent.ts`, and `src/lib/ai/quota.ts` (all `server-only`), enforcing:
- **DB-backed daily quotas:** default `5` requests/user/day and `30` global/day (`AI_PER_USER_DAILY_LIMIT`, `AI_GLOBAL_DAILY_LIMIT`), refunding the global slot when a user hits their personal limit.
- **No PII sent to LLMs:** emails/phones are redacted in food notes, and charity names are replaced with opaque labels (`Charity A`, `Charity B`, `Charity C`) before calling the provider and mapped back on the server.
- **Evidence validation:** AI JSON must reference only valid run-local evidence IDs (`E1`–`E5`). Any invalid output, unknown evidence ID, timeout, quota limit, or disabled flag triggers a labeled **deterministic fallback**.
- **Retry policy:** retries once on the primary provider after a retryable `5xx`/network error or an unusable `200` payload, or fails over to the backup provider when one is configured—never on `429`/`402`/`401`. An invalid model response (bad JSON or unknown evidence ID) gets one retry before falling back.

### 1. Donor Listing Assistant (`POST /api/agents/listing-draft`)
- Plain code identifies missing required fields (`food name`, `category`, `servings`, `expiry time`, `pickup deadline`, `food details`).
- AI only writes a readable title and description from provided food facts—it never fills in expiry, ingredients, allergens, or storage conditions.
- Donor explicitly clicks **Apply to title & details** and publishes through the normal Stage 4 validation flow.

### 2. Verified Charity Match (`POST /api/agents/charity-match`)
- Reuses Stage 6's deterministic matcher (`src/lib/matching.ts`), which drops expired/unavailable listings and unverified, too-small, or too-late charities, then ranks by Haversine distance.
- AI only explains the top 3 matches using anonymized labels; claiming still goes solely through Stage 5's atomic `POST /api/listings/[id]/claim` route.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your values:
   ```env
   MONGODB_URI=
   BETTER_AUTH_SECRET=
   BETTER_AUTH_URL=http://localhost:3000
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   AI_AGENTS_ENABLED=false
   AI_PROVIDER=openrouter
   OPENROUTER_API_KEY=
   OPENROUTER_MODEL=
   AI_PER_USER_DAILY_LIMIT=5
   AI_GLOBAL_DAILY_LIMIT=30
   ```
   For Google OAuth, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from your Google Cloud OAuth client. Add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI for local development. The Google sign-in button stays disabled until both values are configured.
3. Seed synthetic data (idempotent upsert):
   ```bash
   npm run seed
   ```
4. Run locally:
   ```bash
   npm run dev
   ```

## Verification & Test Results

Run the full suite:
```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

If `npm run start` is already running, restart it after `npm run build` so it uses the matching asset manifest.

Latest verified results (all passing, exit `0`):
- **Unit tests (`npm test`):** **43/43 passing** across 12 suites:
  - `tests/listing-validation.test.ts` — publish/draft rules, missing/past expiry, zero/negative/decimal servings, pickup deadline `<=` expiry, supported categories only, stripping untrusted fields, `Asia/Dhaka` ↔ UTC conversion (including values with seconds).
  - `tests/delivery-rules.test.ts` — delivered servings default to the listing amount, partial delivery is allowed, over-reporting, negative and non-integer values are rejected.
  - `tests/claim-rules.test.ts` — verified charity claim allowed; unlinked org (`403`), non-charity (`403`), unverified charity (`403`), expired listing (`409`), already-claimed (`409`), over-capacity (`409`); Haversine distance.
  - `tests/matching.test.ts` — drops unverified/donor/too-small/too-late charities, ranks by distance, handles expired/claimed listings, enforces `assigned → picked_up → delivered`.
  - `tests/ai-foundation.test.ts` — refuses calls when disabled, live response parsing, failover on `500` only (not `429`/`401`/`402`), primary retry on unusable output, one retry on invalid model JSON, fenced JSON validation, unknown evidence ID rejection, fallback mode, quota defaults.
  - `tests/listing-assistant.test.ts` — missing field detection, email/phone redaction, opaque evidence IDs, fallback draft safety.
  - `tests/charity-match-agent.test.ts` — top-3 cap, anonymization in evidence, server-side name restoration.
- **TypeScript (`tsc --noEmit`):** 0 errors.
- **ESLint (`npm run lint`):** 0 errors.
- **Production build (`npm run build`):** 23 routes built cleanly.
- **Secret check:** `.env` is ignored; only `.env.example` is tracked; no API keys or MongoDB URIs exist in Git history or client code.

## Demo Accounts & Roles

The idempotent seed script (`npm run seed`) creates synthetic `.test` records for all four roles:

| Role | Email | Purpose |
| --- | --- | --- |
| Admin | `admin@foodbridge.test` | Organization verification, volunteer assignment, live impact |
| Donor | `donor@foodbridge.test` | Post/edit surplus food listings |
| Charity (verified) | `verified-charity@foodbridge.test` | Browse & atomically claim food |
| Charity (pending) | `pending-charity@foodbridge.test` | Negative test: claiming blocked until verified |
| Volunteer | `volunteer@foodbridge.test` | Mark deliveries picked up & delivered |

> **Note:** Seeded `.test` records are inserted via Mongoose without Better Auth password `account` documents. For interactive email/password sign-in tests, register new `donor`, `charity`, or `volunteer` accounts via `/register` (public signup always blocks `admin` and forces charities to start `verified: false`).

## Limitations

- `AI_AGENTS_ENABLED` defaults to `false` for safe, predictable demos; turn it on only after confirming your OpenRouter key quota.
- End-to-end concurrent HTTP load tests against a live MongoDB Atlas instance should be run manually before production rollout (the atomic claim guard itself is enforced via single `findOneAndUpdate`).
- Photo uploads on listings are not yet wired to object storage; the landing page uses curated local assets in `public/images/`.
