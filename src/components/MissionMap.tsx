import { useMemo } from 'react'
import { divIcon, type LatLngExpression } from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, useMapEvents } from 'react-leaflet'
import type { LatLngPosition } from '../types/mission'

interface MissionMapProps {
  waypoints: LatLngPosition[]
  onAddWaypoint: (position: LatLngPosition) => void
}

function MapClickHandler({ onAddWaypoint }: Pick<MissionMapProps, 'onAddWaypoint'>) {
  useMapEvents({
    click(event) {
      onAddWaypoint([event.latlng.lat, event.latlng.lng])
    },
  })

  return null
}

export default function MissionMap({ waypoints, onAddWaypoint }: MissionMapProps) {
  const center: LatLngPosition = [5.6037, -0.187]
  const routePositions = useMemo<LatLngExpression[]>(
    () => waypoints.map(([latitude, longitude]) => [latitude, longitude]),
    [waypoints],
  )

  return (
    <MapContainer center={center} zoom={13} scrollWheelZoom className="mission-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapClickHandler onAddWaypoint={onAddWaypoint} />
      {waypoints.length > 1 && (
        <Polyline positions={routePositions} pathOptions={{ color: '#2563eb', weight: 4 }} />
      )}
      {waypoints.map(([latitude, longitude], index) => (
        <Marker
          key={`${latitude}-${longitude}-${index}`}
          position={[latitude, longitude]}
          icon={divIcon({
            className: 'routepilot-marker',
            html: `<span>${index + 1}</span>`,
            iconSize: [34, 34],
            iconAnchor: [17, 34],
          })}
        />
      ))}
    </MapContainer>
  )
}
