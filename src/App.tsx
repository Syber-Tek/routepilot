import { useMemo, useState } from 'react'
import MissionMap from './components/MissionMap'
import { estimateMission } from './lib/battery'
import { planRoute } from './lib/planner'
import type { LatLngPosition, MapMode, NoFlyZone } from './types/mission'
import './App.css'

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
  const [draftZone, setDraftZone] = useState<LatLngPosition[]>([])
  const route = useMemo(() => planRoute(waypoints, zones), [waypoints, zones])
  // Estimate battery from the real route when there is one, not the straight lines.
  const estimate = useMemo(() => estimateMission(route.ok ? route.path : waypoints), [route, waypoints])

  const addWaypoint = (position: LatLngPosition) => {
    setWaypoints((current) => [...current, position])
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
    setZones((current) => [...current, { id: crypto.randomUUID(), vertices: draftZone }])
    setDraftZone([])
    setMode('waypoint')
  }

  const cancelDrawingZone = () => {
    setDraftZone([])
    setMode('waypoint')
  }

  const deleteZone = (id: string) => {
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
          <button type="button" onClick={() => setWaypoints((current) => current.slice(0, -1))} disabled={waypoints.length === 0}>
            Undo
          </button>
          <button type="button" onClick={() => setWaypoints([])} disabled={waypoints.length === 0}>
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
            {waypoints.length < 2 ? (
              <p className="route-hint">Add at least two waypoints to plan a route.</p>
            ) : route.ok ? (
              <p className="route-ok">Path ready · {formatDistance(route.distanceM)}</p>
            ) : (
              <p className="route-error">{route.reason}</p>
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
              <button type="button" className="draw-zone-button" onClick={startDrawingZone}>
                Draw zone
              </button>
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

        <div className="map-panel">
          <MissionMap
            waypoints={waypoints}
            zones={zones}
            draftZone={draftZone}
            mode={mode}
            route={route.ok ? route.path : []}
            onAddWaypoint={addWaypoint}
            onAddZonePoint={addZonePoint}
          />
          <div className="map-tip">
            {mode === 'zone' ? 'Click to place zone corners' : 'Click anywhere to add a waypoint'}
          </div>
        </div>
      </section>
    </main>
  )
}

export default App
