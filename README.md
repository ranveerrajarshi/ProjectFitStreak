# FitStreak — Student Fitness & Activity Tracker

**FitStreak** is a responsive, browser-first activity tracker built for students spending long hours at school, tuition, and screens. Anyone can open and use FitStreak immediately with **no login required**, save entries directly in the browser, monitor a rolling 7-day active-minutes goal, and receive live date-based smart alerts—plus a full suite of bonus features including a Movement Timer, Streak Badges, Gemini AI Coach (with Search & Maps grounding), Interactive Google Maps Route Finder, and optional Firebase Cloud Sync & Google Sheets export.

---

## Core Features (IAIB 2026 Required)

- **F1 — Add an entry**: Modal/bottom-sheet form capturing **Date**, **Activity**, **Category**, **Active Minutes** (positive number), **Energy After (1–5)**, and optional notes. Strictly rejects blank fields, zero/negative/non-numeric minutes, durations over 1,440 minutes, future dates, and impossible calendar dates (e.g., `2026-02-30`).
- **F2 — Saved history**: Displays every saved record **newest first** and persists automatically in `localStorage` across refreshes and browser restarts with zero account required.
- **F3 — Edit & delete**: Edit any saved entry or delete with a confirmation modal and one-click **Undo** toast. Dashboard totals, charts, progress bars, streaks, badges, and smart alerts recalculate immediately.
- **F4 — Filter & search**: Filter history simultaneously by live text search (activity, category, or notes), category selector, and start/end date range, with a one-click **Reset Filters** control and live filtered totals.
- **F5 — Goal & dashboard**: Editable weekly active-minutes target (`300 min` default), rolling 7-day window (**today + the 6 days before it**), active days count (`X / 7`), animated goal progress bar, **Minutes by Activity Type** chart (Bar & Share/Donut toggle), and **7-Day Movement Rhythm** chart with daily pace target.
- **F6 — Smart alerts**: Dynamic messages updated instantly from your dates and totals, including:
  - Inactivity gap detection (e.g., *"No activity logged for 3 days. Time to move!"*)
  - Weekly goal gap/surplus calculation (e.g., *"You're 120 minutes short of this week's goal."*)
  - Post-activity energy recovery and consistency insights.
  - Opt-in browser alert notifications (daily reminder time, goal-reached alert, live preview, and one-click **Send Test Alert**) that run directly in the browser with no account required.

## Bonus Features

- **Movement Timer**: Accurate delta-time countdown presets (`5m Stretch`, `10m Walk`, `20m Cardio`, `30m Workout`, custom slider) and Stopwatch mode with optional chime and one-click **Log This Session** handoff.
- **Streak Badges & Personal Milestones**: 8 unlockable milestones derived strictly from logged activity history (*First Step*, *3-Day Spark*, *Full Week Streak*, *Goal Crusher*, *Variety Mover*, *Energy Booster*, *300-Minute Club*, *1,000-Minute Milestone*).
- **FitStreak AI Coach**: Server-side multi-turn chat powered by `@google/genai` (`gemini-helium`) via the Interactions API. Reads your live 7-day summary for tailored suggestions, with switchable **Live Research** (`google_search` grounding with clickable citations) and **Nearby Places** (`google_maps` grounding with place links and review snippets).
- **Explore Nearby Spots (Interactive Map)**: Built with `@vis.gl/react-google-maps`, Places API (New), `AdvancedMarker`, and `Route.computeRoutes()` to discover parks, running tracks, and cycling trails and log estimated route minutes straight into FitStreak.
- **Backup, Cloud Sync & Google Sheets Export**: Instant offline **CSV export** and **JSON backup/restore** (no login), plus optional Google Sign-In for private **Firebase Firestore** cloud sync and confirmed **Google Sheets** spreadsheet creation/append.
- **Personalization, Dark Mode & Collapsible Sidebar**: Persistent Light/Dark mode switch, 5 curated athletic accent themes (**Coral Blaze**, **Cobalt Pulse**, **Emerald Pace**, **Amber Volt**, **Rose Sprint**), collapsible desktop sidebar with a live weekly goal ring, 28-day consistency heatmap, quick-start activity launchers, and keyboard shortcuts (`L` to log, `Space` to start/pause timer, `R` to reset, `Esc` to close modals).

---

## Tech Stack, Libraries & AI Tools

| Category | Tool / Library |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4 |
| Icons & Charts | `lucide-react`, `recharts` |
| Markdown | `react-markdown`, `remark-gfm` |
| Backend | Express 4 (`server.ts`) |
| AI Intelligence | `@google/genai` (Interactions API, `gemini-helium`, `google_search` & `google_maps` grounding) |
| Maps Platform | `@vis.gl/react-google-maps` (Maps JS API, Places API New, Routes API, `AdvancedMarker`) |
| Optional Sync & Export | Firebase Auth & Cloud Firestore (`firebase`), Google Sheets API v4 |
| Fonts | Google Fonts (`Outfit`, `DM Sans`, `JetBrains Mono`) |

---

## Environment Setup

Copy `.env.example` to `.env` and supply your own keys (never commit secrets):

```bash
GEMINI_API_KEY="your-gemini-api-key"
VITE_GOOGLE_MAPS_API_KEY="your-google-maps-api-key"
APP_URL="http://localhost:3000"
```

Run locally:

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Security & Privacy Notes

- No login is required to use any mandatory tracking feature, the timer, badges, Explore map, or AI Coach.
- `GEMINI_API_KEY` is used strictly server-side inside `server.ts` and is never exposed in the client bundle.
- Google OAuth access tokens for optional Google Sheets export are kept strictly in browser memory (never persisted to `localStorage` or `sessionStorage`).
- Firestore rules (`firestore.rules`) enforce strict owner-only access with field validation, ID hardening, and `request.time` integrity.
- No API keys, passwords, or real personal details are committed in this repository.

This app was made using Google Ai Studio

App Live Link:- https://projectfitstreak.ai.studio/

App Screenshots:-

![Project Screenshot](Screenshots/Screenshot1.png)

![Project Screenshot](Screenshots/Screenshot2.png)

![Project Screenshot](Screenshots/Screenshot3.png)

![Project Screenshot](Screenshots/Screenshot4.png)

![Project Screenshot](Screenshots/Screenshot5.png)

![Project Screenshot](Screenshots/Screenshot6.png)

