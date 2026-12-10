# Tyroflow usage receiver

The Worker accepts `POST /usage` with the six numeric fields documented in
[SECURITY.md](../SECURITY.md). It inserts a row into the private D1 database and
adds the UTC time of receipt. The Worker has no route for reading reports.

Run `node --test receiver/tests/test_worker.mjs` from the repository root with
Node.js 24 or later. The tests exercise the Worker with in-memory SQLite and the
same SQL migration used by D1.

The database ID in `wrangler.toml` is a placeholder. A Cloudflare installation
needs a D1 database bound as `USAGE_DB` with the migration applied. A Hostinger
installation needs an HTTP service that implements the same request and uses
private storage. The helper's `USAGE_URL` takes the full HTTPS endpoint URL.

The receiver accepts write requests from any caller. Its totals are indicative.
Request rate limits and retention can be set at the host.
