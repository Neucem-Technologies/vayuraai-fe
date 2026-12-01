# ERP file import — progress

Backend code branch: `feat/erp-tally-live` (continues file import from `feat/erp-tally-excel`).
Frontend Connectors: `feat/erp-tally-live` (`vayuraai-fe/src/pages/settings/connectors.tsx`).
Frontend Mappings and Retention: `feat/erp-s8-mappings-retention`, commits `855dfd7` and `129965d`. Those commits are not in `feat/erp-tally-live`.
Scratch database: `vayura_erp_scratch` on local Postgres. Never the primary `vayura` database.
Application role: `vayura_app` (`NOSUPERUSER NOBYPASSRLS`). SQL: `docs/erp/app-role.sql`.
`TEST_DATABASE_URL=postgresql://vayura:vayura@localhost:5432/vayura_erp_scratch`
`TEST_DATABASE_URL_APP=postgresql://vayura_app:vayura_app_scratch@localhost:5432/vayura_erp_scratch`

The scratch password is a local test credential only.

## Stage checklist

- [x] S0 Baseline and safety net
- [x] S1 Ledger schema
- [x] S2 Connector foundation
- [x] S3 Tally / Excel parsing
- [x] S4 Calculation and conversion
- [ ] S5 Duplicate, overlap, and correction — open, partial. Overlap classifier Done. Overlap job Not started. Correction approve API Not started. Coverage endpoint Not started (no contract defined).
- [ ] S6 Async audit, retention, worker — open, partial. Staged recalculation and raw-file purge Done. Overlap notices Not started. Audit outbox delivery Not started.
- [ ] S7 Backend API — open, partial. Connections, runs, mappings, facility mappings, retention, and Tally test/pull Done. Correction approve and coverage Not started.
- [ ] S8 Frontend — open, partial. Connectors Done on `feat/erp-tally-live`. Mappings and Retention pages Done on `feat/erp-s8-mappings-retention` (commits `855dfd7` and `129965d`), not merged into `feat/erp-tally-live`.
- [ ] S9 Automated verification — open process step, not code.
- [ ] S10 Self-audit — open process step, not code.
- [ ] S11 Final report — open process step, not code.

## Code status

Checked against the current tree. Frontend paths are in `vayuraai-fe`.

- Overlap classifier: Done. `src/modules/integrations/overlap.ts`, `src/modules/integrations/overlap.test.ts`.
- Overlap job on the integrations worker: Not started. `integration-overlap` is only a queue name in `src/lib/queue/names.ts`. `src/workers/integrations.ts` listens to `integration-recalculate` only.
- Overlap notices: Not started. Run summaries are created with `overlapNotices: []` in `src/modules/integrations/run.service.ts` and `src/modules/integrations/tally-live.service.ts`. No review banner in `vayuraai-fe/src/pages/processing.tsx`.
- Correction approve API: Not started. No route or handler under `src/`.
- Coverage endpoint: Not started. No route or handler under `src/`. No contract in `vayuraai-fe/docs/architecture/erp-integration-plan.md` or this log.
- Integrations worker, staged recalculation: Done. `src/workers/integrations.ts`, `src/modules/integrations/recalculate-staged.ts`.
- Integrations worker, raw-file purge: Done. `purgeExpiredRawSnapshots` in `src/modules/integrations/raw-retention.ts` runs on startup and on a 24-hour timer in `src/workers/integrations.ts`. It is not the `integration-retention` queue.
- Audit outbox delivery: Not started. Table `IntegrationAuditOutbox` is in `prisma/schema.prisma`. Queue name `integration-audit` is in `src/lib/queue/names.ts`. Nothing under `src/` writes or delivers the outbox.
- Backend mapping routes: Done. `src/routes/integrations.ts` (`/mappings`, `/facility-mappings`).
- Backend retention routes: Done. `src/routes/integrations.ts` (`GET` and `PUT /retention`).
- Tally live test and pull routes, including error codes: Done. `src/routes/integrations.ts` (`POST /tally/test`, `POST /tally/pull`).
- Frontend Connectors page: Done. `vayuraai-fe/src/pages/settings/connectors.tsx` on `feat/erp-tally-live`.
- Frontend mappings page: Done on `feat/erp-s8-mappings-retention` (`855dfd7`). `vayuraai-fe/src/pages/settings/mappings.tsx`. Not in `feat/erp-tally-live`.
- Frontend retention page: Done on `feat/erp-s8-mappings-retention` (`855dfd7`, whole-number check `129965d`). `vayuraai-fe/src/pages/settings/retention.tsx`. Not in `feat/erp-tally-live`.

## Live Tally pull

`tally_live` is a third provider on `IntegrationConnection`. Settings are host, port, company name, and `includeJournals`. Credential columns stay unused. `POST /integrations/tally/pull` reads the TallyPrime HTTP gateway, stores the XML on a document upload, and queues the normal ingestion pipeline. Extract parses that XML into Tally lines. Review and approve are unchanged, including 409 `ALREADY_POSTED`. A pull with no in-range lines does not create an upload.

## Decisions

1. **Branch base.** The branch is cut from the current product tip (`dev` / `feat/erp-integration*`), which is `main` plus the unmerged shared-dev commit that adds `ReportingPeriod`, `smeSolo`, and maker-checker. Literal `main` (`7588a40` backend, `aab0597` frontend) does not contain those types, so a branch from literal `main` cannot satisfy the period-close and maker-checker rules. No `backup/erp-full` branch exists.
2. **Zoho.** `zoho_books` is an enum value only. No OAuth, API client, or credential encryption.
3. **One file connection per organisation and provider.** Auto-created on the first Tally or Excel upload. Unique `(organisationId, provider)`.
4. **Generic Excel amount-as-quantity.** A Tally or Excel import keeps the rupee amount and does not use it as quantity. A line with money and no quantity stays in review until someone fills quantity and unit. Ordinary CSV invoices are unchanged.
5. **Journals.** The parser marks every journal skipped. During extraction, `includeJournals` plus an active account mapping clears that skip. Unmapped journals stay skipped.
6. **Overlap notices.** In-app only (run summary and review banner). No email and no notification table.
7. **Retention defaults.** Rejected/failed drafts 90 days, run history 24 months, fingerprints 13 months. Admin minimum 30 days. The raw file is a per-import snapshot: failed and unapproved drafts drop the file after the draft period, and an approved import's file drops after the run-history period. Activity records, revisions, and audit events stay. The purge runs from `worker:integrations`.
8. **Corrections.** Controlled correction approve writes a new `ActivityRecordRevision` (`revised` on the new snapshot, `superseded` on the previous) and updates the ledger row in one transaction. Closed periods block it. No destructive migration.

## Assumptions

- Tally exports are Excel sheets with a header row. Synthetic fixtures stand in until a pilot client provides real exports. Column assumptions are listed below.
- Indian dates are day-month-year when both day and month are ambiguous.
- Financial-year labels such as `FY 2025-26` and `01-04-2025 to 31-03-2026` use the start date from `parseDocumentDate` when a start date is present. A bare `FY 2025-26` with no day is needs-date.
- Tax-exclusive amount is the `Value` column when present, otherwise `Debit` for purchase-side lines. It is stored and never used as quantity for Tally.
- Facility region for factor lookup is the mapped facility country, otherwise the organisation country.
- Upload path still assumes today's date when a document has none (`resolveActivityDateDetail`). Tally and Excel lines do not.

## Synthetic fixture columns

| File | Assumed columns |
| --- | --- |
| `day-book.xlsx` | Date, Voucher Type, Voucher Number, Particulars, Debit, Credit |
| `purchase-register.xlsx` | Date, Voucher Type, Voucher Number, Party Name, Ledger Name, Stock Item, Quantity, Rate, Value, Godown, Cost Centre |
| `stock-item-vouchers.xlsx` | Date, Vch Type, Vch No, Stock Item, Godown, Quantity, Rate, Amount |
| `generic-activity.xlsx` | Date, Description, Quantity, Unit, Vendor, Amount, Facility |

Quantity cells may be combined (`500.000 Ltr`). These files are labelled SYNTHETIC in the first sheet name.

## Migration SQL

### `20261117122552_erp_ledger_identity`

- Enum `ActivitySourceKind` (`upload`, `excel`, `tally`, `zoho`, `manual`). `zoho` is unused.
- `AuditAction` values for integration, import runs, correction, and retention.
- `ActivityRecord` and `ActivityRecordRevision`: `sourceKind` NOT NULL default `upload` (backfill), `sourceLabel`, `externalLineId`, `scope3Category` CHECK 1..15, `currency`, `amount` NUMERIC(18,2), `facilityId` nullable FK ON DELETE SET NULL. `documentUploadId` becomes nullable after the new indexes exist.
- Partial unique indexes, created before the old full unique indexes are dropped:
  - `ActivityRecord_upload_line_uidx` on `(documentUploadId, sourceLineId) WHERE documentUploadId IS NOT NULL`
  - `ActivityRecord_external_line_uidx` on `(organisationId, sourceKind, externalLineId) WHERE externalLineId IS NOT NULL`
  - the same two shapes with `revisionNumber` on `ActivityRecordRevision`
- The old unique indexes are dropped with `DROP INDEX IF EXISTS`. The revision index is dropped under both truncated names: `ActivityRecordRevision_documentUploadId_sourceLineId_revisionNu` and `ActivityRecordRevision_documentUploadId_sourceLineId_revisi_key`. Commit `15eb617` (`fix(migrations): drop revision index under both truncated names (IF EXISTS)`).
- A follow-up `migrate dev --create-only` did not propose dropping those partial indexes. It only proposed unrelated drift (drop `IngestionStepRun_documentUploadId_idx`, rename a truncated `EmissionFactor` index). That drift was not applied.

## S1 notes

- `postApprovedLines` is the only insert path used by upload approval. Upload reviews still replace rows for that upload. External posts never delete and throw `DuplicateActivityLineError` (HTTP 409 `ALREADY_POSTED`).
- Characterization tests still pass after the extraction.
- Backend `tsc` clean. Frontend `tsc` clean. DB tests: characterization 5, identity 2.

### `20261117123527_erp_connector_foundation`

Tables, all with `tenantId` + `organisationId`, RLS ENABLE + FORCE, and ActivityRecord-style policies: `IntegrationConnection`, `IntegrationSyncRun`, `ExternalActivityMapping`, `FacilityMapping`, `ExternalFingerprint`, `IntegrationAuditOutbox`, `IntegrationRetentionSettings`. Credential columns on the connection are nullable and unused. Partial unique `IntegrationSyncRun_one_active_upload_uidx` allows one queued or running run per upload. Scope 3 category check is 1..15. Retention check requires at least 30 days. Unrelated index drift was removed and not applied.

## S2 notes

- `requireIntegrationManage` is consultant + `canManageTenant` + `assertOrgInAccess`.
- Routes live at `/api/v1/organisations/:orgId/integrations`. Responses omit credential columns.
- Spreadsheet uploads open an import run and auto-create one connection per provider. Ordinary CSV, including travel, does not.
- Decision: `import_run_started` is written in the same transaction as the run row (one event per run). Per-row progress stays on the outbox in S6.

## S3 notes

- Tally identity is `tally:{type}:{number}:{isoDate}:{ledger}:{item}:{hash8}:{occurrence}` in `tally-parse.ts`.
- Generic Excel identity is `excel:{16 hex of file sha256}:{rowIndex}`. A corrected file is a new identity.
- Tally lines with an unreadable date stay empty (`needsDate`). They do not become today. Generic invoice sheets still use the existing date fallback.
- Sales, receipts, payments, contra, journals, and tax/round-off lines are kept in the parse result with `skippedReason`.
- Decision: journals are skipped in the parser. The connection flag `includeJournals` is enforced when calculation runs (S4), so a journal line is only eligible when that setting is on and the ledger is mapped.

## S4 notes

- Magnitude conversion lives in `magnitude.ts` and is applied only for `tally` and `excel` lines inside `calculateLineEmissions`, which still calls `computeLineKgCo2e`. Upload invoices are unchanged. Money is never converted into quantity. Energy is never converted into volume.
- `npm run worker:integrations` runs `src/workers/integrations.ts`. Concurrency is `INTEGRATION_WORKER_CONCURRENCY` (default 2). The worker payload is `{ organisationId }` only. It reloads the organisation and rewrites staged step outputs. It does not update `ActivityRecord`.
- Mapping create and update enqueue `integration-recalculate` after the audit transaction.

## Risks

- Stale Prisma client in `node_modules` can disagree with `schema.prisma`. S0 ran `prisma generate` against the current schema.
- `prisma migrate` loads `.env`. Commands that touch a database must set `DATABASE_URL` to `vayura_erp_scratch` in the environment first. Prisma does not override an already-set variable.

## Open questions

- Generic Excel amount-as-quantity: closed for Tally and Excel imports. Money is stored and is not the activity quantity. CSV invoices are unchanged.

## Open sign-offs (not code)

- Excel identity for a corrected file. A corrected generic Excel sheet gets a new file hash, so it is not protected by the excel identity (`excelExternalLineId` in `src/modules/integrations/tally-parse.ts`). Product sign-off still required.
- Retention durations. Defaults are in decision 7 and `RETENTION_DEFAULTS` in `src/modules/integrations/retention.service.ts`. Human sign-off is still required before a pilot. This log does not change them.

## Baseline (S0, before feature code)

- Backend `npm test`: 23 passed, 0 failed.
- Backend `tsc --noEmit`: clean after `prisma generate` (a dirty generated client had previously reported `sourceKind` errors that are not in this schema).
- Frontend `tsc --noEmit`: clean.
- Scratch database migrated from zero: 34 migrations, `prisma migrate status` clean.
