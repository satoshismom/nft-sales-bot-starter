# NFT Sales Bot Starter Kit

TypeScript starter kit for an NFT sales bot that fetches collection sales, groups
sweeps, renders image cards, and either previews or posts prepared messages to X.

This repository currently uses CC0mon as the example implementation. The OpenSea
collection, contract, links, and metadata API are configurable through `.env`, but
some runtime copy and image/name adapters in `src/` are still CC0mon-specific.
For another collection, treat those files as the customization points for
Codex/GPT/Crush before live deployment.

## Safety Defaults

- `DRY_RUN=true` is the default. In dry-run mode, the bot does not post to X and
  does not mark sales or sweeps as posted.
- `INCLUDE_LINKS=false` is the default. Public tweets use the footer text only,
  without raw collection URLs.
- Raw URLs in X posts may be classified or billed differently by X, including
  URL-post endpoints such as `ContentCreateWithUrl`. Keep `INCLUDE_LINKS=false`
  until you have confirmed your X API plan and cost exposure.
- Live X posting requires `DRY_RUN=false` plus complete OAuth 1.0a user-context
  credentials.
- Live posting with historical backfill settings is refused unless
  `ALLOW_LIVE_BACKFILL=true`.
- Do not delete `data/posted.json` on a live deployment. It prevents duplicate
  sale and sweep posts.

## Quick Start

```bash
npm install
cp .env.example .env
```

Edit `.env` and set at least:

```bash
OPENSEA_API_KEY=your_opensea_api_key_here
COLLECTION_CONTRACT_ADDRESS=0xYOUR_COLLECTION_CONTRACT_ADDRESS
OPENSEA_COLLECTION_SLUG=your-opensea-collection-slug
COLLECTION_URL=https://opensea.io/collection/your-opensea-collection-slug
RECAP_URL=https://opensea.io/collection/your-opensea-collection-slug
DRY_RUN=true
INCLUDE_LINKS=false
```

For the built-in CC0mon example, `CC0MON_API_BASE` points to a metadata/image API
used by the card renderer and token-name resolver. For another collection, either
provide a compatible API or update the collection adapter code in `src/`.

Run the local checks:

```bash
npm run typecheck
npm test
```

Preview recent sale posts without posting to X:

```bash
DRY_RUN=true npm run dry-run
```

Preview a manual OpenSea backfill window without posting to X:

```bash
DRY_RUN=true npm run backfill-post -- --hours 6
```

The manual backfill command previews by default. Adding `--live` can post to X
when `DRY_RUN=false`, so keep the explicit `DRY_RUN=true` prefix while testing.

## Configuration

Copy `.env.example` to `.env`. Never commit `.env`.

| Variable | Default | Required for | Notes |
| --- | --- | --- | --- |
| `OPENSEA_API_KEY` | empty | Sale fetching | Primary sales source. |
| `COLLECTION_CONTRACT_ADDRESS` | CC0mon in code defaults | Sale filtering | Set this for your collection. |
| `OPENSEA_COLLECTION_SLUG` | `cc0mon` in code defaults | OpenSea Events API | Set this for your OpenSea collection. |
| `CC0MON_API_BASE` | CC0mon in code defaults | Card images and token labels | Replace the adapter for non-CC0mon collections if your API is not compatible. |
| `COLLECTION_URL` | CC0mon in code defaults | Sale tweet footer when links are enabled | Leave `INCLUDE_LINKS=false` unless intentional. |
| `RECAP_URL` | CC0mon in code defaults | Daily recap footer when links are enabled | Usually the collection page. |
| `DRY_RUN` | `true` | All runs | Must be `false` before any X post can be sent. |
| `INCLUDE_LINKS` | `false` | Public tweet text | Keep false to avoid raw URLs and possible different X billing. |
| `POLL_INTERVAL_SECONDS` | `60` | Long-running bot | Start conservative until API usage is understood. |
| `START_MODE` | `latest` | Polling window | Use `latest` for first live startup. |
| `BACKFILL_BLOCKS` | `0` | Historical testing | Keep `0` for first live startup. |
| `ALLOW_LIVE_BACKFILL` | `false` | Live historical posting | Only set true for an intentional live backfill. |
| `DAILY_RECAP_TIME` | `23:59` | Daily recap | Interpreted in `TIMEZONE`. |
| `TIMEZONE` | `America/New_York` | Daily recap | Use an IANA timezone. |
| `ALCHEMY_API_KEY` | empty | Optional fallback/debug | Not needed for the OpenSea-primary path. |
| `ETH_RPC_URL` | empty | ENS lookup and optional Alchemy fallback | Wallets fall back to shortened addresses without it. |
| `ENABLE_ALCHEMY_FALLBACK` | `false` | Optional fallback/debug | Keep false for simple live deployments. |
| `X_API_KEY` | empty | Live X posting | OAuth 1.0a user-context credential. |
| `X_API_SECRET` | empty | Live X posting | OAuth 1.0a user-context credential. |
| `X_ACCESS_TOKEN` | empty | Live X posting | OAuth 1.0a user-context credential. |
| `X_ACCESS_SECRET` | empty | Live X posting | OAuth 1.0a user-context credential. |
| `X_BEARER_TOKEN` | empty | Not used by posting path | Listed for completeness. |

## X Setup

Only configure X credentials when you are ready to test live posting.

1. Create or open an X Developer app for the bot account.
2. Enable Read and Write permissions.
3. Generate OAuth 1.0a user-context credentials.
4. Add `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, and `X_ACCESS_SECRET`
   to `.env`.
5. Keep `DRY_RUN=true` for the first post-test preview:

```bash
DRY_RUN=true npm run post-test
```

When the preview looks right and you intentionally want one real test tweet:

```bash
DRY_RUN=false START_MODE=latest BACKFILL_BLOCKS=0 npm run post-test
```

That command can send a real X post. Do not run it with `DRY_RUN=false` unless
you are ready for the bot account to post.

## Commands

```bash
npm run typecheck
npm test
npm run dry-run
npm run debug-sales
npm run debug-recap
npm run debug-window
npm run backfill-post -- --hours 6
npm run post-test
npm run dev
npm run start
```

`dev` and `start` both run the long-running polling loop. They preview while
`DRY_RUN=true` and can post only when `DRY_RUN=false`.

`npm run dry-run` does not post to X and does not mark sale IDs or sweep
transactions as posted. It may still create local storage files, write ENS cache
entries, render PNG files in `tmp/`, and advance the OpenSea polling checkpoint
in `data/state.json`.

## Safe Launch Sequence

1. Keep dry-run and latest mode enabled:

```bash
DRY_RUN=true
START_MODE=latest
BACKFILL_BLOCKS=0
INCLUDE_LINKS=false
```

2. Preview recent sale posts:

```bash
DRY_RUN=true npm run dry-run
```

3. Preview the X post-test:

```bash
DRY_RUN=true npm run post-test
```

4. Send one real harmless test tweet only after the preview is approved:

```bash
DRY_RUN=false START_MODE=latest BACKFILL_BLOCKS=0 npm run post-test
```

5. Start live sale posting:

```bash
DRY_RUN=false START_MODE=latest BACKFILL_BLOCKS=0 npm run start
```

The bot refuses live posting with backfill settings unless
`ALLOW_LIVE_BACKFILL=true`.

## Backfill Safety

Manual backfill is useful when you want to inspect recent historical sales before
posting. The preview form does not post:

```bash
DRY_RUN=true npm run backfill-post -- --hours 6
```

The live form can post every unposted candidate in the window:

```bash
DRY_RUN=false npm run backfill-post -- --hours 6 --live
```

Do not run the live form until you have reviewed the preview output, confirmed
the X API plan, and backed up `data/posted.json` from any existing live bot.

## Deployment With PM2

Any small Linux server or VM with Node.js 22 can run the bot. No web server or
database is required.

On the server:

```bash
git clone YOUR_GIT_REPO_URL nft-sales-bot
cd nft-sales-bot
npm install
cp .env.example .env
nano .env
```

Use these first-live-start settings:

```bash
DRY_RUN=false
START_MODE=latest
BACKFILL_BLOCKS=0
ALLOW_LIVE_BACKFILL=false
INCLUDE_LINKS=false
POLL_INTERVAL_SECONDS=60
ENABLE_ALCHEMY_FALLBACK=false
```

Test before PM2:

```bash
DRY_RUN=true START_MODE=latest BACKFILL_BLOCKS=0 npm run dry-run
DRY_RUN=true npm run post-test
```

Start with PM2:

```bash
npm install -g pm2
pm2 start npm --name nft-sales-bot -- run start
pm2 status
pm2 save
pm2 startup systemd
```

`pm2 startup` prints one extra command. Review it, run it on the server, then
run `pm2 save` again.

Useful PM2 operations:

```bash
pm2 logs nft-sales-bot
pm2 restart nft-sales-bot
pm2 stop nft-sales-bot
pm2 start nft-sales-bot
```

## Runtime Storage

The bot creates local runtime files:

- `data/state.json`: polling checkpoints and recap state.
- `data/posted.json`: posted sale IDs and sweep transaction hashes.
- `data/sales-log.jsonl`: observed sale log.
- `data/ens-cache.json`: ENS lookup cache.
- `tmp/`: generated cards and images.

These files are private runtime state, not source fixtures. Keep them ignored in
Git. On a live deployment, back up `data/posted.json` before moving servers or
running intentional live backfills.

## Public Release Checklist

Before making a private live-bot repo public:

```bash
git status
git ls-files
git log --all -- .env
git log --all -- data/state.json data/posted.json
```

Confirm `.env` is not tracked. If runtime state files are tracked, untrack them
without deleting local copies:

```bash
git rm --cached data/posted.json data/state.json data/sales-log.jsonl data/ens-cache.json
```

Review the diff before committing. Do not commit real `.env` values, logs,
generated cards, PM2 runtime files, or deployment-only notes.

## Troubleshooting

### OpenSea `401 API key has expired`

Regenerate or create a new OpenSea API key, update `OPENSEA_API_KEY` in `.env`,
and restart the process or PM2 app. Do not paste the key into logs, issues, or
public support threads.

### X `402 CreditsDepleted`

Stop live posting and switch back to `DRY_RUN=true`. This usually means the X
app/account plan has exhausted credits or lacks access to the required posting
endpoint. Check the X developer dashboard before retrying. Keep
`INCLUDE_LINKS=false` unless you have confirmed URL-post billing and endpoint
access.

### No Sales Found

Check `OPENSEA_API_KEY`, `OPENSEA_COLLECTION_SLUG`, and
`COLLECTION_CONTRACT_ADDRESS`. Run:

```bash
npm run debug-sales
```

If the collection has no recent sales, preview a short historical window:

```bash
DRY_RUN=true npm run backfill-post -- --hours 6
```

### Avoiding Duplicate Posts

`data/posted.json` is the duplicate-post guard. Do not delete it on a live bot.
If you move servers, copy it with the deployment. If you are preparing a public
starter repo, untrack it with `git rm --cached` instead of deleting the local
file.

### Safe Backfill Preview Vs Live Backfill

Preview:

```bash
DRY_RUN=true npm run backfill-post -- --hours 6
```

Live:

```bash
DRY_RUN=false npm run backfill-post -- --hours 6 --live
```

The live command can post multiple historical sales. Use it only after reviewing
the preview and confirming duplicate-post state.
