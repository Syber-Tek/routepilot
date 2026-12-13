import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import DronePickerModal from './components/DronePickerModal'
import MissionMap from './components/MissionMap'
import { DRONE_IMAGES } from './components/droneImages'
import { batteryUsedPct, estimateMission, LOW_BATTERY_PCT } from './lib/battery'
import { DEFAULT_DRONE_ID, droneById, rangeM, toKmh, type DroneId } from './lib/drones'
import { DEFAULT_MAP_STYLE_ID, MAP_STYLES, mapStyleById, type MapStyleId } from './lib/mapStyles'
import { positionAtDistance, remainingWaypoints } from './lib/flight'
import { pathDistanceM } from './lib/geo'
import { planRoute } from './lib/planner'
import type { LatLngPosition, MapMode, NoFlyZone } from './types/mission'
import './App.css'

// Three.js is heavy, so the 3D view is loaded only when it is opened.
const DroneView3D = lazy(() => import('./components/DroneView3D'))

function formatDistance(distanceM: number): string {
  return distanceM >= 1000 ? `${(distanceM / 1000).toFixed(2)} km` : `${Math.round(distanceM)} m`
}

function formatDuration(timeMin: number): string {
  const totalSeconds = Math.round(timeMin * 60)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes > 0 ? `${minutes} min ${seconds} s` : `${seconds} s`
}

function App() {
  const [waypoints, setWaypoints] = useState<LatLngPosition[]>([])
  const [zones, setZones] = useState<NoFlyZone[]>([])
  const [mode, setMode] = useState<MapMode>('waypoint')
  const [view, setView] = useState<'map' | '3d'>('map')
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('routepilot-theme') === 'dark' ? 'dark' : 'light',
  )
  const [draftZone, setDraftZone] = useState<LatLngPosition[]>([])
  const [loopClosed, setLoopClosed] = useState(false)
  const [droneId, setDroneId] = useState<DroneId>(DEFAULT_DRONE_ID)
  const [isDroneModalOpen, setIsDroneModalOpen] = useState(false)
  const [mapStyleId, setMapStyleId] = useState<MapStyleId>(DEFAULT_MAP_STYLE_ID)
  const drone = droneById(droneId)
  const mapStyle = mapStyleById(mapStyleId)
  const [isFlying, setIsFlying] = useState(false)
  const [flightPath, setFlightPath] = useState<LatLngPosition[]>([])
  const [flownM, setFlownM] = useState(0)
  // Distance flown before the last replan, so battery keeps counting across replans.
  const [flownBeforeM, setFlownBeforeM] = useState(0)
  const [flightError, setFlightError] = useState<string | null>(null)
  const flownRef = useRef(0)

  // Closing the loop simply adds the start point as the last leg.
  const routeWaypoints = useMemo(
    () => (loopClosed && waypoints.length >= 2 ? [...waypoints, waypoints[0]] : waypoints),
    [loopClosed, waypoints],
  )
  const route = useMemo(() => planRoute(routeWaypoints, zones), [routeWaypoints, zones])
  // Estimate battery from the real route when there is one, not the straight lines.
  const estimate = useMemo(
    () => estimateMission(route.ok ? route.path : waypoints, drone.cruiseSpeedMps, drone.enduranceMin),
    [route, waypoints, drone],
  )

  const activePath = flightPath.length > 0 ? flightPath : route.ok ? route.path : []
  const remainingPathM =
    flightPath.length > 0 ? Math.max(0, pathDistanceM(flightPath) - flownM) : route.ok ? route.distanceM : 0
  const flightTotalM = flightPath.length > 0 ? pathDistanceM(flightPath) : 0
  const progressPct = flightTotalM > 0 ? Math.min(100, (flownM / flightTotalM) * 100) : 0
  const totalFlownM = flownBeforeM + flownM
  const flightTimeMin = totalFlownM / drone.cruiseSpeedMps / 60
  const batteryLeftPct = Math.max(0, 100 - batteryUsedPct(flightTimeMin, drone.enduranceMin))
  const batteryState = batteryLeftPct < LOW_BATTERY_PCT ? 'critical' : batteryLeftPct < 50 ? 'warn' : 'good'
  const dronePosition =
    flightPath.length > 0 && (isFlying || flownM > 0) ? positionAtDistance(flightPath, flownM) : null

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('routepilot-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!isFlying || flightPath.length < 2) return

    const totalM = pathDistanceM(flightPath)
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const deltaM = ((now - last) / 1000) * drone.cruiseSpeedMps
      last = now
      const nextM = Math.min(flownRef.current + deltaM, totalM)
      flownRef.current = nextM
      setFlownM(nextM)
      if (nextM >= totalM) {
        setIsFlying(false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [isFlying, flightPath, drone])

  const stopFlight = () => {
    setIsFlying(false)
    setFlightPath([])
    setFlownM(0)
    setFlownBeforeM(0)
    setFlightError(null)
    flownRef.current = 0
  }

  const selectDrone = (id: DroneId) => {
    if (id === droneId) return
    stopFlight()
    setDroneId(id)
  }

  const addWaypoint = (position: LatLngPosition) => {
    stopFlight()
    setWaypoints((current) => [...current, position])
  }

  const undoWaypoint = () => {
    stopFlight()
    setWaypoints((current) => current.slice(0, -1))
  }

  const clearWaypoints = () => {
    stopFlight()
    setWaypoints([])
  }

  const toggleLoop = () => {
    stopFlight()
    setLoopClosed((current) => !current)
  }

  const handleWaypointClick = (index: number) => {
    // Clicking the start point closes or opens the loop.
    if (index === 0 && waypoints.length >= 2) toggleLoop()
  }

  const toggleFlight = () => {
    if (!route.ok || waypoints.length < 2) return
    if (isFlying) {
      setIsFlying(false)
      return
    }
    setFlightError(null)
    if (flightPath.length === 0 || flownM >= pathDistanceM(flightPath)) {
      // Start, or restart after landing, from the beginning of the planned route.
      setFlightPath(route.path)
      setFlownBeforeM(0)
      setFlownM(0)
      flownRef.current = 0
    }
    setIsFlying(true)
  }

  const startDrawingZone = () => {
    setDraftZone([])
    setMode('zone')
  }

  const addZonePoint = (position: LatLngPosition) => {
    setDraftZone((current) => [...current, position])
  }

  const finishZone = () => {
    // A polygon needs at least three corners.
    if (draftZone.length < 3) return

    const newZone: NoFlyZone = { id: crypto.randomUUID(), vertices: draftZone }
    const nextZones = [...zones, newZone]

    // A zone added mid-flight must not leave the drone flying through it:
    // replan from the drone's current position through the unvisited waypoints.
    if (flightPath.length > 1 && flownM < pathDistanceM(flightPath)) {
      const currentPosition = positionAtDistance(flightPath, flownM)
      const unvisited = remainingWaypoints(routeWaypoints, flightPath, flownM)
      const replanned = planRoute([currentPosition, ...unvisited], nextZones)

      if (replanned.ok) {
        setFlownBeforeM((current) => current + flownM)
        setFlightPath(replanned.path)
        setFlownM(0)
        flownRef.current = 0
      } else {
        setIsFlying(false)
        setFlightError(`Replanning failed: ${replanned.reason}`)
      }
    }

    setZones(nextZones)
    setDraftZone([])
    setMode('waypoint')
  }

  const cancelDrawingZone = () => {
    setDraftZone([])
    setMode('waypoint')
  }

  const deleteZone = (id: string) => {
    stopFlight()
    setZones((current) => current.filter((zone) => zone.id !== id))
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Simulation workspace</p>
          <h1>RoutePilot</h1>
        </div>
        <div className="waypoint-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button type="button" onClick={undoWaypoint} disabled={waypoints.length === 0}>
            Undo
          </button>
          <button type="button" onClick={clearWaypoints} disabled={waypoints.length === 0}>
            Clear
          </button>
        </div>
      </header>

      <section className="workspace">
        <aside className="mission-panel">
          <div>
            <p className="panel-label">Mission</p>
            <h2>Waypoints</h2>
          </div>

          <div className="mode-switch" role="group" aria-label="Map mode">
            <button type="button" className={mode === 'waypoint' ? 'active' : ''} onClick={cancelDrawingZone}>
              Waypoints
            </button>
            <button type="button" className={mode === 'zone' ? 'active' : ''} onClick={startDrawingZone}>
              No-fly zone
            </button>
          </div>

          {waypoints.length === 0 ? (
            <div className="empty-state">
              <strong>Click on the map</strong>
              <span>to add the first waypoint.</span>
            </div>
          ) : (
            <ol className="waypoint-list">
              {waypoints.map(([latitude, longitude], index) => (
                <li key={`${latitude}-${longitude}-${index}`}>
                  <span className="waypoint-number">{index + 1}</span>
                  <div>
                    <strong>{index === 0 ? 'Start point' : `Waypoint ${index}`}</strong>
                    <span>{latitude.toFixed(5)}, {longitude.toFixed(5)}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <div className="drone-panel">
            <p className="panel-label">Drone</p>
            <button type="button" className="drone-selected" onClick={() => setIsDroneModalOpen(true)}>
              <img className="drone-thumb" src={DRONE_IMAGES[drone.id]} alt="" />
              <span className="drone-option-text">
                <strong>{drone.name}</strong>
                <span>{drone.tagline}</span>
              </span>
              <span className="drone-change">Change</span>
            </button>
            <button type="button" className="add-drone-button" onClick={() => setIsDroneModalOpen(true)}>
              + Add drone
            </button>
            <dl className="drone-specs">
              <div>
                <dt>Cruise speed</dt>
                <dd>{drone.cruiseSpeedMps} m/s</dd>
              </div>
              <div>
                <dt>Max speed</dt>
                <dd>
                  {drone.maxSpeedMps} m/s · {Math.round(toKmh(drone.maxSpeedMps))} km/h
                </dd>
              </div>
              <div>
                <dt>Endurance</dt>
                <dd>{drone.enduranceMin} min</dd>
              </div>
              <div>
                <dt>Max range</dt>
                <dd>{formatDistance(rangeM(drone))}</dd>
              </div>
            </dl>
          </div>

          <div className="mission-estimate">
            <p className="panel-label">Estimate</p>
            <dl>
              <div>
                <dt>Distance</dt>
                <dd>{formatDistance(estimate.distanceM)}</dd>
              </div>
              <div>
                <dt>Flight time</dt>
                <dd>{formatDuration(estimate.flightTimeMin)}</dd>
              </div>
              <div>
                <dt>Battery used</dt>
                <dd>{Math.round(estimate.batteryUsedPct)}%</dd>
              </div>
            </dl>
            {estimate.isLowBattery && (
              <p className="battery-warning">
                Low battery: only {Math.round(estimate.batteryRemainingPct)}% would remain.
              </p>
            )}
          </div>

          <div className="route-panel">
            <p className="panel-label">Route</p>
            <div className="route-status" aria-live="polite">
              {waypoints.length < 2 ? (
                <p className="route-hint">Add at least two waypoints to plan a route.</p>
              ) : route.ok ? (
                <p className="route-ok">Path ready · {formatDistance(route.distanceM)}</p>
              ) : (
                <p className="route-error">{route.reason}</p>
              )}
            </div>
            <button
              type="button"
              className={`loop-button${loopClosed ? ' active' : ''}`}
              onClick={toggleLoop}
              disabled={waypoints.length < 2}
            >
              {loopClosed ? 'Open route' : 'Close loop to start'}
            </button>
          </div>

          <div className="flight-panel">
            <p className="panel-label">Flight simulation</p>
            {route.ok && waypoints.length >= 2 ? (
              <>
                <div className="flight-actions">
                  <button type="button" className="primary-button" onClick={toggleFlight}>
                    {isFlying ? 'Pause' : flownM >= route.distanceM ? 'Fly again' : flownM > 0 ? 'Resume' : 'Start flight'}
                  </button>
                  <button type="button" onClick={stopFlight} disabled={flownM === 0 && !isFlying}>
                    Reset
                  </button>
                </div>
                <dl className="flight-stats">
                  <div>
                    <dt>Speed</dt>
                    <dd>{drone.cruiseSpeedMps} m/s</dd>
                  </div>
                  <div>
                    <dt>Flown</dt>
                    <dd>{formatDistance(totalFlownM)}</dd>
                  </div>
                  <div>
                    <dt>Time left</dt>
                    <dd>{formatDuration(remainingPathM / drone.cruiseSpeedMps / 60)}</dd>
                  </div>
                  <div>
                    <dt>Battery left</dt>
                    <dd>{Math.round(batteryLeftPct)}%</dd>
                  </div>
                </dl>
                <div className="hud">
                  <div className="hud-row">
                    <span>Flight progress</span>
                    <span>{Math.round(progressPct)}%</span>
                  </div>
                  <div className="progress-track" role="progressbar" aria-label="Flight progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPct)}>
                    <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>
                  <div className="hud-row">
                    <span>Battery</span>
                    <span>{Math.round(batteryLeftPct)}%</span>
                  </div>
                  <div className="battery-track" role="progressbar" aria-label="Battery remaining" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(batteryLeftPct)}>
                    <div className={`battery-fill ${batteryState}`} style={{ width: `${batteryLeftPct}%` }} />
                  </div>
                </div>
                {batteryLeftPct < LOW_BATTERY_PCT && (
                  <p className="battery-warning">Low battery during this flight.</p>
                )}
                {flightError && <p className="route-error">{flightError}</p>}
              </>
            ) : (
              <p className="route-hint">Plan a safe route first.</p>
            )}
          </div>

          <div className="zone-panel">
            <p className="panel-label">No-fly zones</p>
            {mode === 'zone' ? (
              <div className="draft-controls">
                <p>Click on the map to place corners ({draftZone.length} placed).</p>
                <div className="draft-actions">
                  <button type="button" className="primary-button" onClick={finishZone} disabled={draftZone.length < 3}>
                    Finish zone
                  </button>
                  <button type="button" onClick={cancelDrawingZone}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              zones.length === 0 && <p className="route-hint">No zones yet. Choose "No-fly zone" above to draw one.</p>
            )}

            {zones.length > 0 && (
              <ul className="zone-list">
                {zones.map((zone, index) => (
                  <li key={zone.id}>
                    <span className="zone-swatch" />
                    <span>Zone {index + 1} · {zone.vertices.length} corners</span>
                    <button
                      type="button"
                      className="delete-button"
                      onClick={() => deleteZone(zone.id)}
                      aria-label={`Delete zone ${index + 1}`}
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <div className={`map-panel map-style-${mapStyle.id}`}>
          <label className="map-style-control">
            <select
              aria-label="Map style"
              value={mapStyleId}
              onChange={(event) => setMapStyleId(event.target.value as MapStyleId)}
            >
              {MAP_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.name}
                </option>
              ))}
            </select>
          </label>
          <div className="view-tabs">
            <button type="button" className={view === 'map' ? 'active' : ''} onClick={() => setView('map')}>
              Map
            </button>
            <button type="button" className={view === '3d' ? 'active' : ''} onClick={() => setView('3d')}>
              3D view
            </button>
          </div>
          {view === 'map' ? (
            <MissionMap
              waypoints={waypoints}
              zones={zones}
              draftZone={draftZone}
              mode={mode}
              route={activePath}
              dronePosition={dronePosition}
              mapStyle={mapStyle}
              onAddWaypoint={addWaypoint}
              onAddZonePoint={addZonePoint}
              onFinishZone={finishZone}
              onWaypointClick={handleWaypointClick}
            />
          ) : (
            <Suspense fallback={<div className="view-loading">Loading 3D view…</div>}>
              <DroneView3D
                path={activePath}
                zones={zones}
                flownM={flownM}
                droneId={droneId}
                tileUrlTemplate={mapStyle.url}
                tileAttribution={mapStyle.attributionShort}
              />
            </Suspense>
          )}
          {view === 'map' && (
            <div className="map-tip">
              {mode === 'zone' ? 'Click to place zone corners' : 'Click anywhere to add a waypoint'}
            </div>
          )}
        </div>
      </section>

      <DronePickerModal
        open={isDroneModalOpen}
        selectedId={droneId}
        onSelect={selectDrone}
        onClose={() => setIsDroneModalOpen(false)}
      />
    </main>
  )
}

export default App
