# ClaimSight — AI Auto Damage Assessment Prototype

A customer-ready prototype that lets a claims adjuster (or a policyholder through a self-service portal) upload a photo of a damaged vehicle and instantly get back:

1. **Vehicle metadata** — make, model, year range, color, body style
2. **Damage summary** — location, type, and severity for each damaged area, plus drivability and airbag-deployment flags
3. **Repair-cost estimate** — a low/high USD range with a line-item breakdown
4. **Confidence level and adjuster notes** — so downstream users know how much to trust the output

Built as a single full-stack [Next.js 14](https://nextjs.org/) app so it can be deployed to Vercel in one click.

---

## Quick start (local)

```bash
# 1. Install dependencies
cd car-damage-analyzer
npm install

# 2. Add your Anthropic API key
cp .env.example .env.local
# then edit .env.local and paste your key

# 3. Run the dev server
npm run dev
# open http://localhost:3000
```

You can get an Anthropic API key at <https://console.anthropic.com/>.

### Requirements
- Node.js 18.17+ (or 20+)
- An Anthropic API key with access to a Claude Sonnet model with vision

---

## Deploy to Vercel

1. Push this folder to a new GitHub repository.
2. Go to <https://vercel.com/new>, import the repo, and accept all default settings.
3. Under **Environment Variables**, add:
   - `ANTHROPIC_API_KEY` = your key
   - (optional) `ANTHROPIC_MODEL` = `claude-sonnet-4-5` (default)
4. Click **Deploy**. The app will be live at `https://<your-project>.vercel.app`.

> **Why Vercel?** Next.js API routes run as serverless functions there with no extra config, and the free tier is plenty for a demo.

---

## Architecture

```
┌──────────────────┐         ┌──────────────────────┐        ┌───────────────────┐
│  Browser         │         │  Next.js server      │        │  Anthropic API    │
│  (app/page.tsx)  │ ─HTTP─▶ │  /app/api/analyze/   │ ─HTTP─▶│  Claude Sonnet    │
│  - Upload / URL  │  JSON   │    route.ts          │  SDK   │  (vision)         │
│  - Result cards  │ ◀─JSON─ │  - validates input   │ ◀──────│                   │
└──────────────────┘         │  - calls Claude      │        └───────────────────┘
                             │  - parses JSON reply │
                             └──────────────────────┘
```

### Data flow

1. **Frontend (`app/page.tsx`)** — a single client component with two input modes:
   - File upload (drag-and-drop or click), converted to base64 in the browser.
   - URL paste, sent as-is.
2. **API route (`app/api/analyze/route.ts`)** — Node.js serverless route that:
   - Accepts `{ imageBase64, imageMediaType }` or `{ imageUrl }`.
   - Builds a Claude `messages.create` request with a vision image block.
   - Applies a detailed system prompt that pins Claude to the role of a senior auto-claims adjuster and demands a JSON-only response.
   - Parses the JSON, strips any accidental markdown fences, and returns it to the browser.
3. **AI (Anthropic Claude Sonnet 4.5 with vision)** — does all the work: OCR-style vehicle ID, damage classification, and cost reasoning. No fine-tuning, no extra models, no DB lookups.

### Why this stack?

| Choice | Why |
|---|---|
| **Next.js 14 (App Router)** | Frontend + backend in one repo, one deploy. API routes are serverless functions on Vercel — zero infra. |
| **Anthropic Claude Sonnet 4.5** | Strong vision reasoning, reliable at returning structured JSON, and good at following domain-expert personas like "auto-claims adjuster". |
| **Tailwind CSS** | Fast to build a polished, insurance-industry-appropriate UI without writing CSS from scratch. |
| **TypeScript** | Keeps the prompt contract, API contract, and UI types in sync — fewer "the model returned a string where I expected a number" bugs. |

---

## How the AI logic works

The core of the app is a single prompt. The "intelligence" lives in three places:

1. **Persona and scope (system prompt).** Claude is told it's a 20-year auto-claims adjuster with familiarity with US labor/parts rates. This biases the model toward adjuster-style diction ("left rear quarter panel") and realistic ranges instead of Wikipedia-flavored answers.
2. **Strict JSON schema.** The system prompt describes the exact JSON shape expected — metadata, damage items, cost breakdown, confidence, notes. Because we ask for JSON only, the backend can `JSON.parse` the response directly. A defensive `stripJsonFences` handles rare cases where the model wraps output in markdown.
3. **Structured fallbacks.** If the image is not a vehicle or is too unclear, the prompt instructs Claude to leave damage/cost empty and explain in `notes` rather than hallucinate. Confidence is a separate field so the UI can downgrade trust visually.

No fine-tuning or vector DB is involved — this is a pure prompt-engineering + vision use case, which is exactly what makes it a believable 3–4 hour prototype.

---

## Project structure

```
car-damage-analyzer/
├── app/
│   ├── api/analyze/route.ts   # Backend: calls Claude vision, parses JSON
│   ├── layout.tsx             # Root layout + metadata
│   ├── page.tsx               # Single-page UI (upload, URL, results)
│   └── globals.css            # Tailwind entrypoint
├── .env.example               # Template for ANTHROPIC_API_KEY
├── next.config.mjs
├── package.json
├── postcss.config.mjs
├── tailwind.config.ts
└── tsconfig.json
```

---

## What I'd add with more time

| Priority | Feature | Why |
|---|---|---|
| High | **Persistent claim history (Postgres / Supabase)** | Adjusters need to search previous claims and attach assessments to a policy number. |
| High | **Multi-image per claim** | Real claims have 4–10 photos (all corners + interior + VIN plate). A single image undercounts damage. |
| High | **VIN decode integration** | Scan the VIN from a photo, look up the exact year/trim via NHTSA's free vPIC API — removes the biggest source of metadata uncertainty. |
| Med | **Cost-lookup grounding** | Pipe parts numbers from a service like CCC or Mitchell's catalog so the cost range reflects real parts pricing instead of model priors. Dramatically increases confidence. |
| Med | **User authentication (NextAuth / Clerk)** | So each adjuster only sees their own claims, plus audit trail for compliance. |
| Med | **Human-in-the-loop approval** | Model output marked "draft" until an adjuster approves. Every override is logged and fed back into a fine-tuning or eval set. |
| Low | **PDF export** | Generate a first-notice-of-loss report PDF for the insurer's underwriting system. |
| Low | **Webhook → Guidewire / Duck Creek** | Push the assessment straight into the carrier's core claims system. |

---

## License

Prototype — provided as-is for demonstration purposes. Not a binding repair estimate.
