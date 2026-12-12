# AGENTS.md

Instructions for AI coding agents working on RoutePilot.

## Project

A browser-based drone mission planner and simulator: waypoints and no-fly zones on a map, A* routing, animated flight and replanning. See `README.md` for details.

It is a student project with a two-week timeline. Prefer the simplest thing that works and can be explained in a presentation.

## Stack

React, TypeScript, Vite, Tailwind CSS, Leaflet with react-leaflet, Turf.js, Supabase, Oxlint.

## Commands

```bash
npm install
npm run dev
npm run lint
npm run build
```

Run `npm run lint` and `npm run build` before saying a task is done. There is no test runner yet. If you add tests for the planner, use Vitest and add a `test` script.

## Do not add without asking

- Next.js or a custom backend
- The React Compiler or Vite DevTools
- Another map, state management or UI component library
- ESLint in place of Oxlint
- Real drone, MAVLink or ArduPilot integration

## Structure

- `src/components/`: React components, UI only
- `src/lib/`: planner, geometry, battery model, Supabase client
- `src/types/`: shared types

Keep `src/lib/planner.ts` and the battery model as pure functions with no React or Leaflet imports.

## Code style

- TypeScript strict; avoid `any`.
- Function components and hooks.
- Small files with clear names.
- Put units in names: `distanceM`, `speedMps`, `enduranceMin`.
- Comment why, not what, especially in the planner.

## Important pitfalls

- **Coordinate order:** Leaflet uses `[lat, lng]`; Turf and GeoJSON use `[lng, lat]`. Convert only in `src/lib/geo.ts`.
- Turf polygons must be closed: the first and last coordinates are the same.
- Import `leaflet/dist/leaflet.css`, and give the map container a height.
- Clicking in "draw zone" mode must not also add a waypoint.
- Clean up animation frames and timers in effects.

## Planner rules

- A route must never cross a no-fly zone, including its safety margin.
- Do not allow diagonal moves to cut through a blocked corner.
- Smoothing must recheck each shortcut against all zones.
- If there is no route, return an explicit failure. Never fall back to a straight line.
- Keep the grid size limited so the browser does not freeze.
- Replanning starts from the drone's current position and keeps unvisited waypoints.

## Supabase and security

- Use only the publishable key, from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Never commit `.env.local` or use a secret or service role key.
- Keep Row Level Security enabled on every table.
- The app must still plan and simulate if Supabase is unavailable.

## Way of working
- Plan before you act
- Make one feature at a time and keep the app runnable.
- Explain changes briefly in plain language so the team can defend them.
- Ask before adding dependencies or changing the database schema.
- Never describe the simulation as controlling a real drone.