import { useMemo } from 'react'
import { divIcon, type LatLngExpression } from 'leaflet'
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, TileLayer, useMapEvents } from 'react-leaflet'
import type { LatLngPosition, MapMode, NoFlyZone } from '../types/mission'

interface MissionMapProps {
  waypoints: LatLngPosition[]
  zones: NoFlyZone[]
  draftZone: LatLngPosition[]
  mode: MapMode
  onAddWaypoint: (position: LatLngPosition) => void
  onAddZonePoint: (position: LatLngPosition) => void
}

function MapClickHandler({
  mode,
  onAddWaypoint,
  onAddZonePoint,
}: Pick<MissionMapProps, 'mode' | 'onAddWaypoint' | 'onAddZonePoint'>) {
  useMapEvents({
    click(event) {
      // In draw-zone mode a click must only add a zone corner, never a waypoint.
      const position: LatLngPosition = [event.latlng.lat, event.latlng.lng]
      if (mode === 'zone') {
        onAddZonePoint(position)
      } else {
        onAddWaypoint(position)
      }
    },
  })

  return null
}

const zoneStyle = { color: '#dc2626', weight: 2, fillColor: '#dc2626', fillOpacity: 0.15 }

export default function MissionMap({ waypoints, zones, draftZone, mode, onAddWaypoint, onAddZonePoint }: MissionMapProps) {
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
      <MapClickHandler mode={mode} onAddWaypoint={onAddWaypoint} onAddZonePoint={onAddZonePoint} />
      {waypoints.length > 1 && (
        <Polyline positions={routePositions} pathOptions={{ color: '#2563eb', weight: 4 }} />
      )}
      {zones.map((zone) => (
        <Polygon key={zone.id} positions={zone.vertices} pathOptions={zoneStyle} />
      ))}
      {draftZone.length > 1 && (
        <Polyline positions={draftZone} pathOptions={{ color: '#dc2626', weight: 2, dashArray: '6 6' }} />
      )}
      {draftZone.map(([latitude, longitude], index) => (
        <CircleMarker
          key={`draft-${index}`}
          center={[latitude, longitude]}
          radius={5}
          pathOptions={{ color: '#dc2626', fillColor: '#fff', fillOpacity: 1 }}
        />
      ))}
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
