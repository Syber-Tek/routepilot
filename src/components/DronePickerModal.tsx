import { useEffect, useRef } from 'react'
import { DRONES, toKmh, type DroneId } from '../lib/drones'
import { DRONE_IMAGES } from './droneImages'

interface DronePickerModalProps {
  open: boolean
  selectedId: DroneId
  onSelect: (id: DroneId) => void
  onClose: () => void
}

export default function DronePickerModal({ open, selectedId, onSelect, onClose }: DronePickerModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    document.body.style.overflow = 'hidden'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return

      // Keep Tab inside the dialog.
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
      previouslyFocused?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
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
          <button ref={closeRef} type="button" className="modal-close" onClick={onClose} aria-label="Close">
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
