import { useEffect } from 'react'
import { DRONES, toKmh, type DroneId } from '../lib/drones'
import { DRONE_IMAGES } from './droneImages'

interface DronePickerModalProps {
  open: boolean
  selectedId: DroneId
  onSelect: (id: DroneId) => void
  onClose: () => void
}

export default function DronePickerModal({ open, selectedId, onSelect, onClose }: DronePickerModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="drone-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drone-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="drone-modal-header">
          <div>
            <p className="panel-label">Fleet</p>
            <h2 id="drone-modal-title">Add drone</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <ul className="drone-modal-list">
          {DRONES.map((drone) => (
            <li key={drone.id}>
              <button
                type="button"
                className={`drone-modal-option${drone.id === selectedId ? ' active' : ''}`}
                onClick={() => {
                  onSelect(drone.id)
                  onClose()
                }}
              >
                <img className="drone-thumb" src={DRONE_IMAGES[drone.id]} alt="" />
                <span className="drone-option-text">
                  <strong>{drone.name}</strong>
                  <span>{drone.tagline}</span>
                  <span className="drone-modal-specs">
                    {drone.cruiseSpeedMps} m/s cruise · {drone.maxSpeedMps} m/s ({Math.round(toKmh(drone.maxSpeedMps))} km/h) max ·{' '}
                    {drone.enduranceMin} min
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
