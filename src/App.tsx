import { useState } from 'react'
import MissionMap from './components/MissionMap'
import type { LatLngPosition } from './types/mission'
import './App.css'

function App() {
  const [waypoints, setWaypoints] = useState<LatLngPosition[]>([])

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
