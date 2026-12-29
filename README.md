# FoodBridge

A solo-built surplus food donation platform (EJP-14, Team C) built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas + Mongoose**, **Better Auth**, and **Zod**, with optional AI-assisted workflows.

**Live demo:** <https://foodbridge-indol.vercel.app>  
**Figma design:** <https://www.figma.com/design/GoWxWi12FvbOTLvW8A7PCM/food_bridge?node-id=0-1&t=azh3dYZb2ykvebXt-1>

## Goal

Donors post surplus food with strict expiry and pickup deadlines, verified charities atomically claim eligible food, and volunteers complete pickup and delivery. Live status polling, expiry countdowns, nearby maps, claim notifications, pickup codes, and delivery timelines support the handoff. Optional AI assists with listing drafts, photo-based title/category suggestions, impact reports, pickup briefs, and FAQ answers—without taking autonomous actions or judging food safety.

## Non-Negotiable Rules

1. **Expired food can never be claimed** (`expiresAt <= now` is always rejected server-side).
2. **Only verified charities can claim** (enforced server-side before and inside the claim query).
3. **One listing gets one successful claim**, even under concurrent requests (single atomic MongoDB `findOneAndUpdate`).
4. **AI never publishes, claims, assigns, or judges food safety.**
5. **The app works fully with AI turned off** (`AI_AGENTS_ENABLED=false`).

## Interactive Features

- Listings and claim status refresh by polling; food cards display an expiry countdown with urgency colors.
- Charities can search using plain-language terms, switch between list and Leaflet/OpenStreetMap map views, and receive nearby-food alerts.
- Available listings expose rounded map coordinates; exact pickup coordinates are shared only after a charity claims the listing.
- Donors see claim notifications and the pickup code; volunteers confirm pickup with that code and can follow a time-ordered delivery timeline and route map.
- Donor dashboards analyze recent listing weekdays and suggest a surplus reminder.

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
- **AI:** `POST /api/agents/listing-draft`, `/api/agents/photo-draft`, `/api/agents/charity-match`, `/api/agents/impact-summary`, `/api/agents/delivery-brief`, `/api/agents/help`

## Database Design

| Collection | Main Fields |
| --- | --- |
| `user` | `name`, `email`, `role` (`admin \| donor \| charity \| volunteer`), `organizationId` |
| `organizations` | `slug`, `name`, `type` (`donor \| charity`), `verified`, `capacity`, `lat`, `lng`, `pickupLeadMinutes` |
| `listings` | `donorId`, `title`, `description`, `category`, `servings`, `expiresAt`, `pickupDeadline`, `lat`, `lng`, `status`, `claimedBy`, `claimedAt` |
| `deliveries` | `listingId` (unique), `charityId`, `volunteerId`, `status` (`assigned \| picked_up \| delivered`), donor-only `pickupCode` (cleared at pickup), `deliveredServings` |
| `aiusages` | `key` (`user:<id>:<date>` or `global:<date>`), `count`, `expiresAt` (TTL index) |

Listing status flow: `draft → available → claimed → picked_up → delivered`. All timestamps are stored in **UTC** and displayed in **Asia/Dhaka (+06:00)**.

## AI Features & Fallback

AI requests run through `src/lib/ai/gateway.ts` and `src/lib/ai/quota.ts` (server-side), enforcing:
- **DB-backed daily quotas:** default `5` requests/user/day and `30` global/day (`AI_PER_USER_DAILY_LIMIT`, `AI_GLOBAL_DAILY_LIMIT`), refunding the global slot when a user hits their personal limit.
- **PII safeguards:** emails and phone numbers are redacted from listing notes and help questions; charity names in match evidence are replaced with opaque labels before provider calls.
- **Validated output:** generated listing fields and FAQ selections are schema-checked; evidence-bound agent output can only refer to valid run-local evidence IDs.
- **Deterministic fallback:** timeout, quota limit, invalid output, or disabled AI never blocks listing workflows; AI never publishes, claims, assigns, or judges food safety.
- **Photo consent:** a donor photo is sent to the configured AI provider only after the donor explicitly requests suggestions. The configured model must support image input; the donor reviews suggestions before applying them.
- **Retry policy:** retry once on retryable network/5xx errors or unusable responses, or fail over to a configured backup provider—never on `429`/`402`/`401`.

### 1. Donor Listing Assistant (`POST /api/agents/listing-draft`)
- Plain code identifies missing required fields (`food name`, `category`, `servings`, `expiry time`, `pickup deadline`, `food details`).
- AI only writes a readable title and description from provided food facts—it never fills in expiry, ingredients, allergens, or storage conditions.
- Donor explicitly clicks **Apply to title & details** and publishes through the normal Stage 4 validation flow.

### 2. Photo-assisted draft (`POST /api/agents/photo-draft`)
- Accepts JPEG, PNG, or WebP images up to 2.5 MB and suggests only a neutral title and supported category from visible information.
- It does not infer ingredients, allergens, freshness, safety, serving count, or expiry. The donor reviews any suggestion before applying it.

### 3. Verified Charity Match (`POST /api/agents/charity-match`)
- Reuses Stage 6's deterministic matcher (`src/lib/matching.ts`), which drops expired/unavailable listings and unverified, too-small, or too-late charities, then ranks by Haversine distance.
- AI only explains the top 3 matches using anonymized labels; claiming still goes solely through Stage 5's atomic `POST /api/listings/[id]/claim` route.

### 4. Impact, delivery brief, and help
- Weekly impact summaries report database-calculated totals; AI may turn those facts into a short summary.
- Volunteer delivery briefs order today's pickups by time and use the same validated delivery data.
- The help assistant can only select from the curated FoodBridge FAQ; it cannot provide free-form or outside-knowledge answers.
- Bangla and English listing drafts are supported. Plain-language charity searches are parsed into ordinary filters and do not require an AI call.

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

## Verification

Run the full suite:
```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

The test suite covers claim and delivery rules, pickup codes, approximate map coordinates, natural-language filters, Bangla/English drafts, AI provider behavior, and FAQ/impact helper logic. Restart `npm run start` after a production build so it uses the matching asset manifest.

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
- Food photos are used for an explicitly requested AI suggestion and are not stored as listing attachments; the landing page uses curated local assets in `public/images/`.
- Maps use public OpenStreetMap tiles and need no API key; a vision-capable AI model is required for photo suggestions.
