# AGENTS.md — XyonWork (web + backend)

## Priority

**Quality over speed.** The user explicitly asked for well-made changes. Read the code
around the change, keep the existing patterns, and verify before proposing a commit.
Never push without showing the diff and getting approval.

## What this repo is

React 19 + TypeScript + Vite SPA (`/pages`, `/components`, `/services`) and an Express +
Prisma/PostgreSQL API under `/backend`. Self-hosted with Docker/Coolify. Native Android
client lives in the separate repository `XyonWorkApp`.

## Commands

```bash
npm install
npx tsc --noEmit
npm run build
cd backend && npm install && npm start
```

`npm run build` stamps `backend/version.json`; revert that generated file if it was not
part of the intended change.

## Rules

- Spanish UI copy; English identifiers except API/DB fields.
- Every query must be scoped by role (employee / manager / admin) using the existing
  middleware.
- Never commit `.env`, tokens, SMTP/VAPID/JWT secrets or database URLs.
- New DB changes: idempotent SQL in `backend/prisma/migrations/NNN_name.sql`; never
  destructive changes in the automatic schema sync.
- Reports: CSV export neutralizes formulas (`csvCell`); PDF generation must fail visibly,
  never leave a spinner forever.
- Web push exists (`web-push` + VAPID + `public/push-sw.js`); the Android app does not use it.

## Map

| Area | Files |
|------|-------|
| Routes / guards | `App.tsx` |
| API client | `services/api.ts` |
| Authenticated files | `utils/fileUtils.ts` |
| Attendance PDF | `utils/attendanceReport.ts` |
| Admin fichajes + CSV | `pages/admin/Fichajes.tsx` |
| Backend routes | `backend/src/routes.js` |
| Backend controllers/services | `backend/src/controllers`, `backend/src/services` |
| Prisma | `backend/prisma/schema.prisma`, `backend/prisma/migrations` |

## Compliance

Legal, security, backups and roadmap live in `docs/compliance/` (start with
`docs/compliance/14-ai-handbook.md` and `docs/compliance/AGENTS.md`). Decisions: ADR-xxx in
`docs/compliance/16-decision-log.md`. Do not implement without the user's explicit approval.

## Current change log

See `docs/AGENT_CHANGELOG.md`. Latest session:
- Time-tracking audit: local-date helpers (the web calendar marked the previous day in
  Spain), local-time adjustment modal, live status refresh (web focus / Android resume),
  per-day manage panel (clock today, request missing exit) and backend hardening
  (missing exit, per-user lock, GPS errors no longer swallowed).
- Password-reset link no longer breaks on load: `boot.js` is stamped with the build
  version (no reload loop) and the reset page keeps the token in `history.state`;
  `boot.js` never auto-reloads `/reset-password`.
- Android App Links: `/.well-known/assetlinks.json` (env `ANDROID_APP_CERT_SHA256`) and an
  intent filter in XyonWorkApp for `/reset-password` on `work.xyoncloud.win`.
- Password-reset/invite emails: links now use the deployment domain (FRONTEND_URL or the
  request host); removed the hard-coded `portalempleado.xyoncloud.win` fallback
  (`backend/src/utils/appUrl.js`).
- Fixed Admin → Fichajes “Exportar” (dead button): downloads department monthly CSV.
- Hardened Calendar “Informe” PDF: logo timeout/error fallback, signature guard, toasts,
  corrected signature canvas scaling.
- Added project skill `.claude/skills/xyon-web/SKILL.md`.

## Pending / next

- Optional: real FCM push for the Android app once Firebase credentials exist
  (`google-services.json` + service-account JSON + backend env var).
- Admin → Fichajes “Mes actual” now loads the monthly department endpoint; the Calendar
  sends `year/month` when navigating.

## Skills

- `.claude/skills/xyon-web/SKILL.md` — this repo.
- `.claude/skills/frontend-design`, `mobile-android-design`, `android-development`,
  `sast-configuration`, `stride-analysis-patterns` — imported references.
