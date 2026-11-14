# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev` — Vite dev server
- `npm run build` — typecheck (`tsc --noEmit`) then `vite build`
- `npm test` — Vitest; one test: `npx vitest run -t "rollOver"`

## Architecture

Single-screen weekly todo app (React 18 + Vite + TypeScript, no router or state library).

- `src/db.ts` — Dexie database `week` (tables `tasks`, `routine`, `entries`, `seeded`, `kv`), one row per record with string ids. Sync via `dexie-cloud-addon` only when `VITE_DEXIE_CLOUD_URL` is set (`.env.local`); unset = local-only. `dexie-cloud.key` is the admin secret (gitignored). A one-time migration copies old `localStorage["week.*"]` data in.
- `src/store.ts` — `useTable`/`useKV` are live-query hooks over Dexie. `useTasks()` builds on them; `rollOver()` moves undone tasks from past days to today and runs on load, on task changes and on `visibilitychange`. Routine tasks get the id `routineId:date` so two devices seeding the same day don't duplicate.
- `src/dates.ts` — dates are local-time `YYYY-MM-DD` strings (never `toISOString`, which shifts the day near midnight). Weeks start on Monday.
- `src/App.tsx` — header, week summary and 7 `Day` cards.

## Design system

UI uses the user's **Mono** design system (claude.ai artifact `EtpdMt6EAXnszB6rdseEFB`): square, JetBrains Mono, one orange, phone first. `src/mono/tokens.css` and `src/mono/bundle.css` are copied verbatim from it; components are plain `mono-*` CSS classes, not Tailwind. Re-copy those two files to pick up design changes. App-specific layout lives in `src/app.css`. Theme comes from `prefers-color-scheme` via `data-theme` on `<html>` (`src/main.tsx`).
