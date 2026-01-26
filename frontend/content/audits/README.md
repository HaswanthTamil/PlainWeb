# Audit storage directory

This directory stores filtered audit results (failing audits only).

- Files are automatically cleaned up after 30 days
- Raw Lighthouse JSON is NEVER stored here
- Only filtered results are persisted

File naming format: `YYYY-MM-DD_HH-MM-SS_domain.json`
