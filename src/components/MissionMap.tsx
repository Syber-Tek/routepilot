import { divIcon } from 'leaflet'
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMapEvents } from 'react-leaflet'
import droneIconSvg from '../assets/drone.svg?raw'
import type { LatLngPosition, MapMode, NoFlyZone } from '../types/mission'

interface MissionMapProps {
  waypoints: LatLngPosition[]
  zones: NoFlyZone[]
  draftZone: LatLngPosition[]
  mode: MapMode
  route: LatLngPosition[]
  dronePosition: LatLngPosition | null
  onAddWaypoint: (position: LatLngPosition) => void
  onAddZonePoint: (position: LatLngPosition) => void
  onWaypointClick: (index: number) => void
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

export default function MissionMap({
  waypoints,
  zones,
  draftZone,
  mode,
  route,
  dronePosition,
  onAddWaypoint,
  onAddZonePoint,
  onWaypointClick,
}: MissionMapProps) {
  const center: LatLngPosition = [5.6037, -0.187]

  return (
    <MapContainer center={center} zoom={13} scrollWheelZoom className="mission-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapClickHandler mode={mode} onAddWaypoint={onAddWaypoint} onAddZonePoint={onAddZonePoint} />
      {route.length > 1 && (
        <>
          <Polyline positions={route} pathOptions={{ color: '#ffffff', weight: 8, opacity: 0.85 }} />
          <Polyline positions={route} pathOptions={{ color: '#16a34a', weight: 4 }} />
        </>
      )}
      {zones.map((zone, index) => (
        <Polygon key={zone.id} positions={zone.vertices} pathOptions={zoneStyle}>
          <Tooltip permanent direction="center" className="zone-tooltip">
            Zone {index + 1}
          </Tooltip>
        </Polygon>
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
          eventHandlers={{
            click: (event) => {
              // A marker click must not also add a waypoint on the map.
              event.originalEvent.stopPropagation()
              onWaypointClick(index)
            },
          }}
          icon={divIcon({
            className: 'routepilot-marker',
            html: `<span>${index + 1}</span>`,
            iconSize: [34, 34],
            iconAnchor: [17, 34],
          })}
        >
          {index === 0 && <Tooltip direction="top" offset={[0, -34]}>Click to close or open the loop</Tooltip>}
        </Marker>
      ))}
      {dronePosition && (
        <Marker
          position={dronePosition}
          icon={divIcon({
            className: 'drone-marker',
            html: droneIconSvg,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
          })}
        />
      )}
    </MapContainer>
  )
}
