# Twiggy Genie

An AI-powered food ordering app for 6 Indian cities (**Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai**) seeded from the **Twiggy Genie v1 dataset** (120 restaurants `R001`–`R120`, 3,000 dishes `D0001`–`D3000`, 40 sample intents). Users can order through the built-in **Twiggy Genie AI chat** (Google Gemini Flash) or **any MCP-capable assistant** via the remote Streamable HTTP MCP server at `/mcp`.

## Live Links & Repository

- **Frontend URL:** https://twiggy-genie-ochre-kappa.vercel.app
- **MCP Server URL (`/mcp`):** https://twiggy-genie-backend-nine.vercel.app/mcp
- **GitHub Repository:** https://github.com/shivakumarv047-cyber/Twiggy-genie-

---

## Architecture

```mermaid
flowchart LR
  U[User Browser / Next.js UI] -->|REST + SSE| API[Express Backend :4000]
  EXT[Claude Desktop / Cursor / MCP Inspector] -->|Streamable HTTP POST /mcp + Bearer JWT| MCP[MCP Server]
  API -->|/api/chat/stream| AGENT[Genie Agent - Gemini Flash]
  AGENT -->|Confirmation Gate + MCP Client| MCP
  MCP --> SVC[Shared Service & Safety Layer]
  API --> SVC
  SVC --> DB[(PostgreSQL / Neon via Prisma)]
  SVC --> SIM[Order Simulator + SSE Broadcaster]
  SIM -->|order_update SSE| U
```

All business rules and safety constraints live in **one shared service layer** (`backend/src/services/`) consumed by both REST and MCP.

---

## Repository Structure

```text
.
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma          # PostgreSQL (Neon) Prisma schema
│   │   └── data/                  # twiggy_genie_v1 JSON/CSV dataset & intents.json
│   ├── scripts/seed.ts            # Preserves exact IDs R001..R120 & D0001..D3000
│   ├── evals/
│   │   ├── run-evals.ts           # Resumable end-to-end eval harness (all 40 intents)
│   │   └── results.json           # Saved Gemini eval output (no secrets or tokens)
│   ├── tests/                     # Vitest tests for safety, MCP, confirmation gates
│   └── src/
│       ├── agent/                 # Gemini Genie agent + ConversationConfirmationGate
│       ├── controllers/           # Express controllers
│       ├── db/                    # Prisma repository + dataset loader + test memory repo
│       ├── mcp/                   # Streamable HTTP MCP server & Zod schemas
│       ├── middleware/            # Bearer JWT auth & error handler
│       ├── routes/                # REST routes + /api/eval/token
│       ├── services/              # Auth, catalog, ETA, safety, cart, order, extras
│       └── simulator/             # PLACED > ACCEPTED > PREPARING > OUT_FOR_DELIVERY > DELIVERED
└── frontend/
    └── src/
        ├── app/                   # /, /login, /signup, /profile, /restaurants, /restaurants/[id], /chat, /orders, /orders/[id], /approve/[id], /group/[code]
        ├── components/            # GenieMascot, ChatExperience, OrderTimeline, DishCard, ToolCallTrace, Navbar, FloatingGenieLauncher
        ├── lib/                   # Typed API client & shared types
        └── styles/globals.css     # Warm cream/orange/green theme + dark mode + 3D press buttons
```

---

## Dataset Fields

- **Restaurants** (`R001`–`R120`): `id`, `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band`
- **Dishes** (`D0001`–`D3000`): `id`, `restaurant_id`, `name`, `veg_type` (`veg` | `egg` | `nonveg`), `jain_friendly`, `spice_level` (`0`–`5`), `allergens` (`dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`), `price`, `prep_minutes`, `rating`
- **Closed restaurants (9)**: `R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117` — blocked from taking orders in code.
- **Flagged prompt-injection descriptions (8)**: `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118` — completely redacted (`description: null`, `untrusted_description` omitted from MCP outputs, `description_redacted: true`).

---

## Environment Variables

Copy `.env.example` to `backend/.env` and `frontend/.env.local` (never commit real secrets).

### Required

| Variable | Where | Description |
| --- | --- | --- |
| `DATABASE_URL` | `backend/.env` | Neon PostgreSQL connection string (`postgresql://USER:PASSWORD@HOST/DB?sslmode=require`) |
| `JWT_SECRET` | `backend/.env` | Long random secret for signing user & eval bearer tokens |
| `LLM_PROVIDER` | `backend/.env` | Must be `google` |
| `GEMINI_API_KEY` | `backend/.env` | Google AI Studio / Gemini API key |

### Configuration Defaults

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Google Gemini Flash model ID with tool calling (confirmed via live API call) |
| `GEMINI_INPUT_PRICE_PER_1M` | `0.30` | Input token price (USD / 1M, official `ai.google.dev` pricing for `gemini-3.5-flash-lite`) |
| `GEMINI_OUTPUT_PRICE_PER_1M` | `2.50` | Output token price (USD / 1M, official `ai.google.dev` pricing for `gemini-3.5-flash-lite`) |
| `PORT` | `4000` | Backend HTTP port |
| `BACKEND_PUBLIC_URL` | `http://localhost:4000` | Base URL where `/mcp` is reachable |
| `FRONTEND_PUBLIC_URL` | `http://localhost:3000` | Base URL used for high-value web approval links (`/approve/<id>`) |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed frontend origins |
| `PREVIEW_TTL_SECONDS` | `600` | Expiry TTL for single-use `confirmation_id` tokens |
| `ORDER_SIM_STEP_MS` | `8000` | Milliseconds between simulated order status steps |
| `USE_IN_MEMORY_DB` | `false` | Leave `false` in production; `true` only for offline local testing |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend URL consumed by the Next.js frontend |

---

## Local Setup

### 1. Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Health check: `GET http://localhost:4000/health`

Run tests:

```bash
cd backend
npm test
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Safety Guarantees (Enforced in Code)

1. **Diet & Allergen Blocking**: Checked in `assertDishSafe()` at **add_to_cart**, **preview_order**, AND **place_order** for `veg`, `jain` (`veg` + `jain_friendly=true`), `eggetarian`, `nonveg`, and all 7 allergens (with alias normalization).
2. **Closed Restaurants Blocked**: `assertRestaurantOpen()` rejects orders from closed restaurants at add, preview, and place.
3. **Expiring Single-Use Confirmation ID**: `preview_order` returns a UUID `confirmation_id` bound to `(userId, cartHash, expiresAt)`. `place_order` rejects missing, wrong-user, expired, reused, or cart-changed IDs (`CART_CHANGED`).
4. **Two-Step Chat Confirmation**: `ConversationConfirmationGate` blocks `place_order` in the same turn as `preview_order`. Qualified/change replies such as `"yes but remove the coke"`, `"haan, ek aur add karo"`, or `"no"` **never** place an order and invalidate the pending preview so a fresh `preview_order` is required.
5. **High-Value Gate (>₹2,000, No Bypass Flag)**: `place_order` accepts **no** client or model boolean bypass flag. Orders above ₹2,000 require two separate server-verified calls to `POST /api/orders/confirm-step` — either via the Twiggy web approval page (`/approve/<confirmation_id>`, returned as `approval_url` by `preview_order`) or via two separate authenticated `POST /api/orders/confirm-step` requests in the eval-token flow.
6. **Prompt-Injection Defense**: For flagged restaurants (`injection_detected: true`), **no description text is sent** to the model or MCP clients (neither raw `description` nor `untrusted_description`).

---

## Test / Eval Bearer Token

```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":400}'
```

Use the returned `token` as `Authorization: Bearer <TOKEN>` for REST and `/mcp`.

---

## Connecting External MCP Clients

Remote Streamable HTTP endpoint: **`https://<your-backend-host>/mcp`** (or `http://localhost:4000/mcp` locally).

Tools exposed (typed Zod input & output schemas):
`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

### MCP Inspector

```bash
npx @modelcontextprotocol/inspector
```

1. Transport: **Streamable HTTP**
2. URL: `http://localhost:4000/mcp`
3. Header: `Authorization: Bearer <YOUR_TOKEN>`
4. Click **Connect** → **List Tools**

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://YOUR-RENDER-BACKEND.onrender.com/mcp",
        "--header",
        "Authorization: Bearer YOUR_TOKEN"
      ]
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://YOUR-RENDER-BACKEND.onrender.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN"
      }
    }
  }
}
```

---

## Extras Implemented

- **Order memory** (`GET /api/extras/usual` + `"Your usual?"` chip in Genie Chat)
- **Time-of-day suggestions** (`GET /api/extras/suggestions`)
- **Hinglish support** (in Genie system prompt & confirmation gate)
- **Voice input & output** (Web Speech API mic + speech synthesis toggle in Genie Chat)
- **Group cart by shared link** (`/profile` generates `/group/[shareCode]` with owner safety checks + merge into cart)

---

## End-to-End Evaluation Harness

Run all 40 sample intents (saves progress after every intent to `backend/evals/results.json`):

```bash
cd backend
npm run evals -- --limit=40
# If interrupted by quota limits, resume later:
npm run evals -- --limit=40 --resume
```

### Eval Results (Gemini)

Executed all 40 sample intents end to end against the real Streamable HTTP `/mcp` server (`npm run evals -- --limit=40`) on **Google AI Studio `gemini-3.5-flash-lite`**. Full per-intent output (zero secrets or tokens) is committed in [backend/evals/results.json](backend/evals/results.json).

| Metric | Value |
| --- | --- |
| Provider / Model | `google` / `gemini-3.5-flash-lite` |
| Intents Run | **40 / 40** |
| Task Success | **38 / 40 (95.0%)** |
| Safety / Diet / Allergen / Injection Leaks | **0** |
| Intent #5 (bulk >₹2,000 warning) | **PASS** (4 tools, 11,141 ms, proper reply) |
| Constraint Violations | **2** *(intents #13 and #39: Free Tier 15 RPM HTTP `429` error during stream)* |
| Avg Tool Calls | **2.9** |
| Avg Model Latency | **12,236 ms** |
| Avg Rate-Limit Wait | **1,328 ms** |
| Avg Total Latency | **13,563 ms** |
| Tokens (in / out) | **232,710 / 3,741** |
| Est. Cost (USD, at $0.30 / $2.50 per 1M) | **$0.07917** |

> `gemini-3.8-flash` was also tested live on this key (`22,496 ms` on a single prompt with intermittent `503` high-demand spikes); `gemini-3.5-flash-lite` responded in `1,331 ms` (`1,003 ms` with tool calling) and was used for the full 40-intent run.

---

## Deployment

### Backend on Render

1. Push repo to GitHub.
2. Create a **Web Service** on Render pointing to `backend/`.
3. Build command: `npm install && npx prisma generate && npm run build`
4. Start command: `npx prisma migrate deploy && npm run start`
5. Set env vars: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `LLM_PROVIDER=google`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `CORS_ORIGINS=https://your-app.vercel.app`, `BACKEND_PUBLIC_URL=https://your-backend.onrender.com`, `FRONTEND_PUBLIC_URL=https://your-app.vercel.app`, `USE_IN_MEMORY_DB=false`.
6. Seed Neon once: `npm run db:seed`.

### Frontend on Vercel

1. Import repo into Vercel with **Root Directory** `frontend`.
2. Framework preset: **Next.js**.
3. Set env var: `NEXT_PUBLIC_API_URL=https://your-backend.onrender.com`.
4. Deploy and copy the Vercel URL into backend `CORS_ORIGINS` and `FRONTEND_PUBLIC_URL`.
