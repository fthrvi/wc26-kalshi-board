# WC26 / Kalshi Board

Real-time World Cup 2026 dashboard: live scores + lineups (FIFA open API), Kalshi
match markets, and an Elo/Poisson model with edge highlighting against market prices.

## Run

```bash
cd ~/kalshi-worldcup/web
npm install
npm run dev        # http://localhost:3210
```

## Kalshi live quotes (optional but recommended)

Kalshi's API hides prices from anonymous calls. To light up live quotes:

1. kalshi.com → Settings → API → create an API key (you get a key ID + RSA private key file).
2. Save the private key as `~/kalshi-worldcup/web/kalshi-key.pem` (gitignored).
3. Create `.env.local`:

```
KALSHI_API_KEY_ID=your-key-id
KALSHI_PRIVATE_KEY_PATH=/Users/MentoringInstitute/kalshi-worldcup/web/kalshi-key.pem
```

Restart the dev server. The status line on the board flips to "authenticated".
The key is only ever used server-side to *read* market data; the app never places orders.

## Model

`data/ratings.json` holds Elo seeds per team (analyst estimates, early 2026), host
bonuses (MEX/USA/CAN), and two tunables (`totalGoalsBase`, `eloSlope`). Edit the file
and refresh — it is read on every request. Edge chips: lime = model says the leg is
≥2 points cheap (+EV), red = ≥2 points expensive, grey = within noise.

## Reports

Markdown files in `../reports/` named like `2026-06-11-MEX-RSA.md` auto-link to their
match page and render at `/reports`.

## Bot & Bank (`/bot`)

Once your API key is set, this page shows your live Kalshi **bankroll**, your open
**World Cup positions** (with mark-to-market P&L vs the model), and **bot suggestions**:
every match leg where the model is ≥2 probability points cheaper than the buy price,
sized at quarter-Kelly (capped by `BOT_MAX_STAKE_USD`). Nothing trades automatically —
each "Place" button opens a confirm dialog and submits a single limit order only after
you approve it. Orders are logged to `data/botlog.json`.

Tuning knobs (in `.env.local`): `BOT_MIN_EDGE_PTS`, `BOT_MAX_STAKE_USD`.

> Safety: the order path refuses any ticker outside the `KXWCGAME` series and clamps
> count (1–1000) and price (1–99¢). The key is used server-side only.

## Visuals

- **Pitch view** — both confirmed XIs drawn in formation (SVG), live from FIFA team sheets.
- **Win-probability gauge**, **scoreline heatmap** (live score cell highlighted),
  **head-to-head strength bars**, **model-bar vs market-tick**, **price-history worm**
  (Kalshi candlesticks), and a **live event timeline**.
- **Standings** (`/standings`) — all 12 groups, auto-updating, live results provisional.

## Data sources

- FIFA: `api.fifa.com/api/v3` calendar + live match (unauthenticated; cached 12–45 s).
- Kalshi: `api.elections.kalshi.com/trade-api/v2` series `KXWCGAME` (cached 25 s).
- Polling: board 30 s, match detail 20 s, schedule 60 s.
