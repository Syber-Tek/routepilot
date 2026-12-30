import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { DroneId } from '../lib/drones'
import { positionAtDistance } from '../lib/flight'
import { pathDistanceM, toLocalMeters } from '../lib/geo'
import { boundsOf, chooseTileZoom, tileBounds, tileUrl, tilesForBounds } from '../lib/tiles'
import type { LatLngPosition, NoFlyZone } from '../types/mission'

interface DroneView3DProps {
  path: LatLngPosition[]
  zones: NoFlyZone[]
  flownM: number
  droneId: DroneId
  tileUrlTemplate: string
  tileAttribution: string
}

// Everything in the scene is in real metres, so sizes and heights are comparable.
const ALTITUDE_M = 120
const ZONE_HEIGHT_M = 120
const DRONE_SIZE_M = 6
const MIN_SPAN_M = 100

/** Static scene geometry in metres: x = east, z = south, y = up. */
interface SceneLayout {
  origin: LatLngPosition
  points: [number, number][]
  zoneRings: [number, number][][]
  toWorld: (local: [number, number]) => [number, number]
  spanM: number
}

function buildSceneLayout(path: LatLngPosition[], zones: NoFlyZone[]): SceneLayout {
  const origin = path[0] ?? zones[0]?.vertices[0] ?? [0, 0]
  const localPath = path.map((position) => toLocalMeters(origin, position))
  const localZones = zones.map((zone) => zone.vertices.map((vertex) => toLocalMeters(origin, vertex)))
  const all = [...localPath, ...localZones.flat()]

  const toWorldWith = (centerX: number, centerY: number) => ([east, north]: [number, number]): [number, number] => [
    east - centerX,
    -(north - centerY),
  ]

  if (all.length === 0) {
    return { origin, points: [], zoneRings: [], toWorld: toWorldWith(0, 0), spanM: MIN_SPAN_M }
  }

  const xs = all.map(([east]) => east)
  const ys = all.map(([, north]) => north)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const spanM = Math.max(maxX - minX, maxY - minY, MIN_SPAN_M)
  const toWorld = toWorldWith((minX + maxX) / 2, (minY + maxY) / 2)

  return {
    origin,
    points: localPath.map(toWorld),
    zoneRings: localZones.map((ring) => ring.map(toWorld)),
    toWorld,
    spanM,
  }
}

function Ground({ spanM, showGrid }: { spanM: number; showGrid: boolean }) {
  const size = Math.max(400, spanM * 4)
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#e8eef7" />
      </mesh>
      {showGrid && <gridHelper args={[size, 80, '#aebdd2', '#d5dfec']} />}
    </>
  )
}

interface MapTileData {
  url: string
  position: [number, number, number]
  size: [number, number]
}

/** Real map tiles covering the route, placed flat in the scene. */
function buildMapTiles(
  path: LatLngPosition[],
  zones: NoFlyZone[],
  layout: SceneLayout,
  tileUrlTemplate: string,
): MapTileData[] {
  const all = [...path, ...zones.flatMap((zone) => zone.vertices)]
  if (all.length === 0) return []

  const bounds = boundsOf(all)
  const zoom = chooseTileZoom(bounds)

  return tilesForBounds(bounds, zoom).map((tile) => {
    const tileArea = tileBounds(tile)
    const center: LatLngPosition = [(tileArea.north + tileArea.south) / 2, (tileArea.east + tileArea.west) / 2]
    const northWest = layout.toWorld(toLocalMeters(layout.origin, [tileArea.north, tileArea.west]))
    const southEast = layout.toWorld(toLocalMeters(layout.origin, [tileArea.south, tileArea.east]))
    const worldCenter = layout.toWorld(toLocalMeters(layout.origin, center))

    return {
      url: tileUrl(tile, tileUrlTemplate),
      position: [worldCenter[0], 0.2, worldCenter[1]],
      size: [Math.abs(southEast[0] - northWest[0]), Math.abs(southEast[1] - northWest[1])],
    }
  })
}

function MapTile({ url, position, size }: MapTileData) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)

  useEffect(() => {
    let loaded: THREE.Texture | null = null
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      loaded = new THREE.Texture(image)
      loaded.colorSpace = THREE.SRGBColorSpace
      loaded.needsUpdate = true
      setTexture(loaded)
    }
    image.src = url
    return () => {
      image.onload = null
      if (loaded) loaded.dispose()
    }
  }, [url])

  // Nothing is drawn until the tile loads, so the plain ground shows instead.
  if (!texture) return null
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}

/**
 * A curve that follows a polyline exactly, segment by segment.
 * TubeGeometry needs a Curve, and Catmull-Rom would bulge off the real route.
 */
class PolylineCurve extends THREE.Curve<THREE.Vector3> {
  private readonly points: THREE.Vector3[]
  private readonly lengths: number[]
  private readonly total: number

  constructor(points: THREE.Vector3[]) {
    super()
    this.points = points
    this.lengths = [0]
    for (let i = 1; i < points.length; i += 1) {
      this.lengths.push(this.lengths[i - 1] + points[i].distanceTo(points[i - 1]))
    }
    this.total = this.lengths[this.lengths.length - 1] || 1
  }

  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const distance = Math.min(Math.max(t, 0), 1) * this.total
    for (let i = 1; i < this.lengths.length; i += 1) {
      if (distance <= this.lengths[i]) {
        const segment = this.lengths[i] - this.lengths[i - 1] || 1
        const ratio = (distance - this.lengths[i - 1]) / segment
        return target.copy(this.points[i - 1]).lerp(this.points[i], ratio)
      }
    }
    return target.copy(this.points[this.points.length - 1])
  }
}

function RouteLine({ points, spanM }: { points: [number, number][]; spanM: number }) {
  const curve = useMemo(() => {
    if (points.length < 2) return null
    return new PolylineCurve(points.map(([x, z]) => new THREE.Vector3(x, 0.8, z)))
  }, [points])

  if (!curve) return null
  return (
    <mesh>
      <tubeGeometry args={[curve, Math.max(64, points.length * 4), Math.max(1, spanM * 0.001), 6, false]} />
      <meshStandardMaterial color="#16a34a" emissive="#16a34a" emissiveIntensity={0.45} />
    </mesh>
  )
}

function ZonePrism({ ring }: { ring: [number, number][] }) {
  const geometry = useMemo(() => {
    if (ring.length < 3) return null
    const shape = new THREE.Shape()
    ring.forEach(([x, z], index) => {
      if (index === 0) shape.moveTo(x, -z)
      else shape.lineTo(x, -z)
    })
    shape.closePath()
    const shapeGeometry = new THREE.ExtrudeGeometry(shape, { depth: ZONE_HEIGHT_M, bevelEnabled: false })
    shapeGeometry.rotateX(-Math.PI / 2)
    return shapeGeometry
  }, [ring])

  if (!geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#dc2626" transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  )
}

interface DronePlacement {
  position: [number, number]
  heading: number
}

function placeDrone(path: LatLngPosition[], layout: SceneLayout, flownM: number): DronePlacement | null {
  if (path.length === 0) return null
  const totalM = pathDistanceM(path)
  const clampedM = Math.min(flownM, totalM)
  // A short lookahead/behind gives a stable heading, even at the ends.
  const from = layout.toWorld(toLocalMeters(layout.origin, positionAtDistance(path, Math.max(0, clampedM - 1))))
  const to = layout.toWorld(toLocalMeters(layout.origin, positionAtDistance(path, Math.min(totalM, clampedM + 1))))
  const heading = Math.hypot(to[0] - from[0], to[1] - from[1]) < 1e-6 ? 0 : Math.atan2(to[0] - from[0], to[1] - from[1])
  const position = layout.toWorld(toLocalMeters(layout.origin, positionAtDistance(path, clampedM)))
  return { position, heading }
}

type DroneShape = 'quad' | 'ducted' | 'camera' | 'cargo' | 'rocket'

interface DroneLook {
  shape: DroneShape
  accent: string
  body: string
}

// Each profile gets its own silhouette and colour in the 3D view.
const DRONE_LOOKS: Record<DroneId, DroneLook> = {
  fpv: { shape: 'quad', accent: '#60a5fa', body: '#0f172a' },
  racing: { shape: 'quad', accent: '#f97316', body: '#1f2937' },
  cinematic: { shape: 'rocket', accent: '#38bdf8', body: '#0f172a' },
  whoop: { shape: 'ducted', accent: '#a78bfa', body: '#1e293b' },
  heavy: { shape: 'cargo', accent: '#94a3b8', body: '#334155' },
  'dji-mini': { shape: 'camera', accent: '#cbd5e1', body: '#475569' },
  'dji-mavic': { shape: 'camera', accent: '#94a3b8', body: '#1f2937' },
  'dji-avata': { shape: 'ducted', accent: '#f472b6', body: '#1e293b' },
  'dji-fpv': { shape: 'quad', accent: '#facc15', body: '#111827' },
  record: { shape: 'rocket', accent: '#f59e0b', body: '#0f172a' },
}

const ROTOR_CORNERS: [number, number][] = [
  [-0.6, -0.6],
  [0.6, -0.6],
  [-0.6, 0.6],
  [0.6, 0.6],
]

function Drone({ position, heading, droneId }: DronePlacement & { droneId: DroneId }) {
  const look = DRONE_LOOKS[droneId]
  const rotorRefs = useRef<(THREE.Mesh | null)[]>([])
  const groupRef = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    for (const rotor of rotorRefs.current) {
      if (rotor) rotor.rotation.y += delta * 45
    }
    if (groupRef.current) {
      groupRef.current.position.y = ALTITUDE_M + Math.sin(state.clock.elapsedTime * 2.5) * 1.5
    }
  })

  const rotorPositions: [number, number][] = look.shape === 'rocket'
    ? [[-0.35, 0.55], [0.35, 0.55]]
    : ROTOR_CORNERS

  return (
    <group
      ref={groupRef}
      position={[position[0], ALTITUDE_M, position[1]]}
      rotation={[0, heading, 0]}
      scale={DRONE_SIZE_M}
    >
      {/* Main body */}
      {look.shape === 'rocket' ? (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.14, 0.9, 6, 12]} />
          <meshStandardMaterial color={look.body} metalness={0.45} roughness={0.35} />
        </mesh>
      ) : (
        <mesh>
          <boxGeometry args={[0.5, 0.16, look.shape === 'camera' ? 0.9 : 0.7]} />
          <meshStandardMaterial color={look.body} metalness={0.35} roughness={0.45} />
        </mesh>
      )}

      {/* Camera pod / gimbal */}
      <mesh position={[0, look.shape === 'camera' ? -0.16 : -0.08, 0.34]}>
        <sphereGeometry args={[look.shape === 'camera' ? 0.13 : 0.09, 12, 12]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.7} />
      </mesh>

      {/* Cargo payload */}
      {look.shape === 'cargo' && (
        <mesh position={[0, -0.24, 0]}>
          <boxGeometry args={[0.34, 0.24, 0.34]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      )}

      {/* Arms */}
      {look.shape !== 'rocket' && (
        <>
          <mesh rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[1.6, 0.05, 0.08]} />
            <meshStandardMaterial color={look.body} />
          </mesh>
          <mesh rotation={[0, -Math.PI / 4, 0]}>
            <boxGeometry args={[1.6, 0.05, 0.08]} />
            <meshStandardMaterial color={look.body} />
          </mesh>
        </>
      )}

      {/* Rotors, with ducts on the prop-guarded profiles */}
      {rotorPositions.map(([x, z], index) => (
        <group key={`${x}-${z}`} position={[x, 0.1, z]}>
          {look.shape === 'ducted' && (
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.3, 0.05, 8, 24]} />
              <meshStandardMaterial color={look.accent} />
            </mesh>
          )}
          <mesh
            ref={(element) => {
              rotorRefs.current[index] = element
            }}
          >
            <boxGeometry args={[0.62, 0.015, 0.05]} />
            <meshStandardMaterial color={look.accent} emissive={look.accent} emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[0, -0.06, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.12, 8]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      ))}

      {/* Shadow and height line keep the altitude readable. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -ALTITUDE_M + 0.6, 0]}>
        <circleGeometry args={[0.7, 24]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0, -ALTITUDE_M / 2, 0]}>
        <cylinderGeometry args={[0.02, 0.02, ALTITUDE_M, 4]} />
        <meshBasicMaterial color="#64748b" transparent opacity={0.4} />
      </mesh>
    </group>
  )
}

interface OrbitRefs {
  azimuth: { current: number }
  elevation: { current: number }
  radiusFactor: { current: number }
}

function CameraRig({ target, spanM, orbit }: { target: [number, number, number]; spanM: number; orbit: OrbitRefs }) {
  const { camera } = useThree()
  const targetVec = useMemo(() => new THREE.Vector3(), [])
  const desiredVec = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    targetVec.set(...target)
    const { azimuth, elevation, radiusFactor } = orbit
    const radius = Math.max(25, spanM * radiusFactor.current)
    desiredVec.set(
      targetVec.x + radius * Math.cos(elevation.current) * Math.sin(azimuth.current),
      targetVec.y + radius * Math.sin(elevation.current),
      targetVec.z + radius * Math.cos(elevation.current) * Math.cos(azimuth.current),
    )
    camera.position.lerp(desiredVec, 0.12)
    camera.lookAt(targetVec)
  })

  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export default function DroneView3D({ path, zones, flownM, droneId, tileUrlTemplate, tileAttribution }: DroneView3DProps) {
  const layout = useMemo(() => buildSceneLayout(path, zones), [path, zones])
  const drone = useMemo(() => placeDrone(path, layout, flownM), [path, layout, flownM])
  const mapTiles = useMemo(
    () => buildMapTiles(path, zones, layout, tileUrlTemplate),
    [path, zones, layout, tileUrlTemplate],
  )

  const azimuth = useRef(0.7)
  const elevation = useRef(0.55)
  const radiusFactor = useRef(0.12)
  const drag = useRef<{ x: number; y: number } | null>(null)

  const target: [number, number, number] = drone ? [drone.position[0], ALTITUDE_M, drone.position[1]] : [0, ALTITUDE_M / 2, 0]
  const spanM = layout.spanM

  return (
    <div
      className="drone-view"
      onPointerDown={(event) => {
        drag.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerMove={(event) => {
        if (!drag.current) return
        azimuth.current -= (event.clientX - drag.current.x) * 0.008
        elevation.current = clamp(elevation.current + (event.clientY - drag.current.y) * 0.006, 0.15, 1.35)
        drag.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerUp={() => {
        drag.current = null
      }}
      onPointerLeave={() => {
        drag.current = null
      }}
      onWheel={(event) => {
        radiusFactor.current = clamp(radiusFactor.current * (1 + event.deltaY * 0.001), 0.02, 2)
      }}
    >
      <Canvas camera={{ position: [spanM * 0.1, spanM * 0.12, spanM * 0.16], fov: 45, near: 0.5, far: 50000 }}>
        <color attach="background" args={['#eef3fa']} />
        <fog attach="fog" args={['#eef3fa', spanM * 0.9, spanM * 4]} />
        <ambientLight intensity={0.8} />
        <hemisphereLight args={['#dbeafe', '#94a3b8', 0.5]} />
        <directionalLight position={[spanM * 0.3, spanM * 0.6, spanM * 0.2]} intensity={1.4} />
        <Ground spanM={spanM} showGrid={mapTiles.length === 0} />
        {mapTiles.map((tile) => (
          <MapTile key={tile.url} {...tile} />
        ))}
        <RouteLine points={layout.points} spanM={spanM} />
        {layout.zoneRings.map((ring, index) => (
          <ZonePrism key={index} ring={ring} />
        ))}
        {drone && <Drone position={drone.position} heading={drone.heading} droneId={droneId} />}
        <CameraRig target={target} spanM={spanM} orbit={{ azimuth, elevation, radiusFactor }} />
      </Canvas>
      <div className="view-hint">Drag to orbit · scroll to zoom · {tileAttribution}</div>
    </div>
  )
}
