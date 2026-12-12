import { useMemo, useState } from 'react'
import MissionMap from './components/MissionMap'
import { estimateMission } from './lib/battery'
import type { LatLngPosition } from './types/mission'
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
  const estimate = useMemo(() => estimateMission(waypoints), [waypoints])

  const addWaypoint = (position: LatLngPosition) => {
    setWaypoints((current) => [...current, position])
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
        </aside>

        <div className="map-panel">
          <MissionMap waypoints={waypoints} onAddWaypoint={addWaypoint} />
          <div className="map-tip">Click anywhere to add a waypoint</div>
        </div>
      </section>
    </main>
  )
}

export default App
