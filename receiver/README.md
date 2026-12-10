# Tyroflow usage receiver

The Worker accepts `POST /usage` with the six numeric fields documented in
[SECURITY.md](../SECURITY.md). It inserts a row into the private D1 database and
adds the UTC time of receipt. The Worker has no route for reading reports.

Run `node --test receiver/tests/test_worker.mjs` from the repository root with
Node.js 24 or later. The tests exercise the Worker with in-memory SQLite and the
same SQL migration used by D1.

The database ID in `wrangler.toml` is a placeholder. A Cloudflare installation
needs a D1 database bound as `USAGE_DB` with the migration applied. Use Wrangler
4.36.0 or later and give `USAGE_RATE_LIMITER` a namespace ID unique to this
receiver in your account. A Hostinger installation needs an HTTP service that
accepts the same reports, limits writes, and uses private storage. The helper's
`USAGE_URL` takes the full HTTPS endpoint URL.

The Worker shares an allowance of about 60 reports per minute across all
callers at each Cloudflare location. It uses the route as the rate limit key and
returns HTTP 429 without writing when the limiter denies a report. Reports are
unauthenticated, so treat totals as estimates. Set a retention policy at the
chosen host before enabling the sender.
[Cloudflare Workers rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
