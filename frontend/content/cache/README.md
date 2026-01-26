# Cache Directory

This directory stores the JSON database for caching Lighthouse reports.

- File: `reports-cache.json`
- Retention: 1 week (7 days)
- Auto-cleanup: Expired records are removed on read/write operations

## Cache Structure

Each cached report includes:
- URL and metrics combination (cache key)
- Full Lighthouse result (raw JSON, transient in cache)
- Filtered audit result
- Creation and expiration timestamps

## use-old-report Flag

When `use-old-report: true` is sent in the request:
- The API checks this cache first
- If a valid (non-expired) report exists, it's returned immediately
- If no cache exists or it's expired, a new Lighthouse audit runs

This significantly speeds up repeated audits of the same URL.
