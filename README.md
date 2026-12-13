# RoutePilot

Autonomous mission planning software for drones, built as a browser-based simulation. You mark waypoints and no-fly zones on a map, RoutePilot plans a safe route around the zones, and a simulated drone flies it, replanning when a new obstacle appears.

Level 300 practical project: Autonomous Mission Planning Software.

> **Simulation only.** RoutePilot does not connect to or control a physical drone.

## Problem

Planning a drone mission by hand is slow and error-prone. A straight line between two points may cross a restricted area or need more battery than the drone has. RoutePilot automates the routing and warns the operator before the flight.

## Features

Tick each item as it is finished.

- [x] Map with click-to-add waypoints, undo and clear
- [x] Distance, flight time and battery estimates
- [x] Drawing and deleting no-fly zones
- [x] Automatic routing around zones (A*)
- [x] Animated flight with battery, speed and time remaining
- [x] 3D view of the drone flying the route (Three.js)
- [x] Selectable drone profiles with speed, endurance and range
- [x] Replanning when a zone is added mid-flight
- [ ] Saving and loading missions

## Tech stack

| Area | Tool |
|---|---|
| App | React + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Map | Leaflet, react-leaflet, OpenStreetMap |
| Geometry | Turf.js |
| Route planning | A* written in TypeScript |
| Database | Supabase (Postgres) |
| Linting | Oxlint |

## Getting started

You need a current Node.js LTS release, npm and an internet connection (for map tiles).

```bash
git clone <your-repo-url>
cd routepilot
npm install
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`.

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run the linter |
| `npm test` | Run the planner tests with Vitest |
| `npm run preview` | Preview the production build |

### Tailwind setup

Add the plugin in `vite.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

Then add `@import "tailwindcss";` to `src/index.css`.

## Supabase setup

Only needed for saving and loading missions.

1. Create a Supabase project.
2. In the Authentication settings, enable anonymous sign-ins.
3. Run this in the SQL editor:

```sql
create table missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  name text not null,
  waypoints jsonb not null,
  no_fly_zones jsonb not null default '[]',
  created_at timestamptz not null default now()
);

alter table missions enable row level security;

create policy "Users manage their own missions"
on missions for all to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
```

4. Create `.env.local` in the project root:

```
VITE_SUPABASE_URL=your-project-url
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Check that `.env.local` is ignored by Git. Never put a secret or service role key in this app, because everything in it is visible in the browser.

The app should call `supabase.auth.signInAnonymously()` when there is no session. Missions are then tied to that browser, so clearing its data loses access to them.

## How it works

1. The operator places a start point, waypoints and no-fly zones.
2. The planner divides the area into a grid and blocks cells inside zones, plus a safety margin.
3. A* finds the shortest path through open cells between each pair of waypoints.
4. The path is smoothed by removing unnecessary points, without cutting through a zone.
5. The simulator moves the drone along the path and updates its battery and time.
6. If a new zone blocks the remaining route, the planner replans from the drone's current position.

If no route exists, or a waypoint is inside a zone, the app says so instead of drawing a path.

### Battery and time model

This is a deliberately simple estimate:

- flight time = route distance ÷ cruise speed
- battery used (%) = flight time ÷ maximum endurance × 100

Starting assumptions are 10 m/s and 20 minutes of endurance. The app warns when less than 20% battery would remain. Wind, payload, climbing and turning are ignored.

## Project structure

```
src/
  components/   Map, controls, status panel
  lib/          Planner, geometry, battery model, Supabase client
  types/        Shared TypeScript types
  App.tsx
  main.tsx
```

## Timeline (two weeks)

| Days | Goal |
|---|---|
| 1–2 | Map and waypoints |
| 3 | Distance, time and battery |
| 4 | No-fly zones |
| 5–7 | A* routing |
| 8–9 | Flight animation |
| 10 | Replanning |
| 11 | Save and load |
| 12–14 | Testing, report and demo |

## Demo script

1. Place a start point and a destination.
2. Show the distance and battery estimate.
3. Draw a no-fly zone across the route and show it rerouting.
4. Start the simulation.
5. Add another zone ahead of the drone and show it replanning.
6. Save the mission and load it again.

## Limitations and future work

- No real drone connection; ArduPilot SITL is a possible next step.
- Routes are two-dimensional, with no altitude or terrain.
- No-fly zones are drawn by the user and are not official airspace data.
- Map tiles need an internet connection.