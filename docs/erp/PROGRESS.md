# ERP file import — progress

Frontend branch: `feat/erp-tally-live`.

The full stage log, decisions, and verification notes are in `vayuraai-be/docs/erp/PROGRESS.md`, `AUDIT.md`, and `FINAL.md`. This copy matches the checklist.

## Stage checklist

- [x] S0 Baseline and safety net
- [x] S1 Ledger schema
- [x] S2 Connector foundation
- [x] S3 Tally / Excel parsing
- [x] S4 Calculation and conversion
- [x] S5 Duplicate, overlap, and correction
- [x] S6 Async audit, retention, worker
- [x] S7 Backend API
- [x] S8 Frontend
- [x] S9 Automated verification — backend unit and scratch-database suites passed. See `vayuraai-be/docs/erp/PROGRESS.md`.
- [x] S10 Self-audit — `vayuraai-be/docs/erp/AUDIT.md`.
- [x] S11 Final report — `vayuraai-be/docs/erp/FINAL.md`. The production build, live worker, and browser pass are still open.

## Frontend

- Connectors: `/settings/connectors`, including the approved-coverage table for the selected dates.
- Mappings: `/settings/mappings`. Firm admin only.
- Retention: `/settings/retention`. Firm admin only.
- Review shows the overlap notice and a per-line flag.
- Emissions has an “Approve correction” form. The API blocks the original approver and a closed period.

Imported lines stay staged until a person approves them. There is no Zoho credential UI.

## Still needs a person

- A corrected generic Excel file gets a new hash, so it is a new line. Product sign-off is still open.
- Retention defaults need a human sign-off before a pilot.
