import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { positionAtDistance } from '../lib/flight'
import { pathDistanceM, toLocalMeters } from '../lib/geo'
import { boundsOf, chooseTileZoom, tileBounds, tileUrl, tilesForBounds } from '../lib/tiles'
import type { LatLngPosition, NoFlyZone } from '../types/mission'

interface DroneView3DProps {
  path: LatLngPosition[]
  zones: NoFlyZone[]
  flownM: number
}

// The scene is normalised so the longest side of the route spans this many units.
const SCENE_SPAN = 30
const DRONE_HEIGHT = 1.1
const MIN_SPAN_M = 50

/** Static scene geometry in local 3D units: x = east, z = south, y = up. */
interface SceneLayout {
  origin: LatLngPosition
  points: [number, number][]
  zoneRings: [number, number][][]
  toWorld: (local: [number, number]) => [number, number]
}

function buildSceneLayout(path: LatLngPosition[], zones: NoFlyZone[]): SceneLayout {
  const origin = path[0] ?? zones[0]?.vertices[0] ?? [0, 0]
  const localPath = path.map((position) => toLocalMeters(origin, position))
  const localZones = zones.map((zone) => zone.vertices.map((vertex) => toLocalMeters(origin, vertex)))
  const all = [...localPath, ...localZones.flat()]

  if (all.length === 0) {
    return { origin, points: [], zoneRings: [], toWorld: ([east, north]) => [east, -north] }
  }

  const xs = all.map(([east]) => east)
  const ys = all.map(([, north]) => north)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const span = Math.max(maxX - minX, maxY - minY, MIN_SPAN_M)
  const scale = SCENE_SPAN / span
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2

  // North becomes -z so the map's "up" points away from the camera.
  const toWorld = ([east, north]: [number, number]): [number, number] => [
    (east - centerX) * scale,
    -(north - centerY) * scale,
  ]

  return {
    origin,
    points: localPath.map(toWorld),
    zoneRings: localZones.map((ring) => ring.map(toWorld)),
    toWorld,
  }
}

function Ground({ showGrid }: { showGrid: boolean }) {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#e8eef7" />
      </mesh>
      {showGrid && <gridHelper args={[80, 80, '#aebdd2', '#d5dfec']} />}
    </>
  )
}

interface MapTileData {
  url: string
  position: [number, number, number]
  size: [number, number]
}

/** Real OSM tiles covering the route, placed flat in the scene. */
function buildMapTiles(path: LatLngPosition[], zones: NoFlyZone[], layout: SceneLayout): MapTileData[] {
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
      url: tileUrl(tile),
      position: [worldCenter[0], 0.005, worldCenter[1]],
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

function RouteLine({ points }: { points: [number, number][] }) {
  const curve = useMemo(() => {
    if (points.length < 2) return null
    return new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.06, z)))
  }, [points])

  if (!curve) return null
  return (
    <mesh>
      <tubeGeometry args={[curve, Math.max(48, points.length * 4), 0.05, 6, false]} />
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
    const shapeGeometry = new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false })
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

function Drone({ position, heading }: DronePlacement) {
  const rotorRefs = useRef<(THREE.Mesh | null)[]>([])
  const groupRef = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    for (const rotor of rotorRefs.current) {
      if (rotor) rotor.rotation.y += delta * 45
    }
    if (groupRef.current) {
      groupRef.current.position.y = DRONE_HEIGHT + Math.sin(state.clock.elapsedTime * 2.5) * 0.04
    }
  })

  return (
    <group ref={groupRef} position={[position[0], DRONE_HEIGHT, position[1]]} rotation={[0, heading, 0]}>
      <mesh>
        <boxGeometry args={[0.55, 0.18, 0.75]} />
        <meshStandardMaterial color="#0f172a" metalness={0.35} roughness={0.45} />
      </mesh>
      {/* Camera pod marks the front. */}
      <mesh position={[0, -0.09, 0.34]}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={0.7} />
      </mesh>
      <mesh rotation={[0, Math.PI / 4, 0]}>
        <boxGeometry args={[1.7, 0.05, 0.08]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh rotation={[0, -Math.PI / 4, 0]}>
        <boxGeometry args={[1.7, 0.05, 0.08]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {([[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const).map(([x, z], index) => (
        <group key={index} position={[x, 0.1, z]}>
          <mesh
            ref={(element) => {
              rotorRefs.current[index] = element
            }}
          >
            <boxGeometry args={[0.62, 0.015, 0.05]} />
            <meshStandardMaterial color="#60a5fa" emissive="#60a5fa" emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[0, -0.06, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 0.12, 8]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        </group>
      ))}
      {/* Soft shadow on the ground. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -DRONE_HEIGHT + 0.02, 0]}>
        <circleGeometry args={[0.55, 24]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.18} />
      </mesh>
    </group>
  )
}

interface OrbitRefs {
  azimuth: { current: number }
  elevation: { current: number }
  radius: { current: number }
}

function CameraRig({ target, orbit }: { target: [number, number, number]; orbit: OrbitRefs }) {
  const { camera } = useThree()
  const targetVec = useMemo(() => new THREE.Vector3(), [])
  const desiredVec = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    targetVec.set(...target)
    const { azimuth, elevation, radius } = orbit
    desiredVec.set(
      targetVec.x + radius.current * Math.cos(elevation.current) * Math.sin(azimuth.current),
      targetVec.y + radius.current * Math.sin(elevation.current),
      targetVec.z + radius.current * Math.cos(elevation.current) * Math.cos(azimuth.current),
    )
    camera.position.lerp(desiredVec, 0.12)
    camera.lookAt(targetVec)
  })

  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export default function DroneView3D({ path, zones, flownM }: DroneView3DProps) {
  const layout = useMemo(() => buildSceneLayout(path, zones), [path, zones])
  const drone = useMemo(() => placeDrone(path, layout, flownM), [path, layout, flownM])
  const mapTiles = useMemo(() => buildMapTiles(path, zones, layout), [path, zones, layout])

  const azimuth = useRef(0.7)
  const elevation = useRef(0.55)
  const radius = useRef(7)
  const drag = useRef<{ x: number; y: number } | null>(null)

  const target: [number, number, number] = drone ? [drone.position[0], DRONE_HEIGHT, drone.position[1]] : [0, 1, 0]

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
        radius.current = clamp(radius.current + event.deltaY * 0.01, 3.5, 30)
      }}
    >
      <Canvas camera={{ position: [8, 9, 13], fov: 45 }} dpr={[1, 2]}>
        <color attach="background" args={['#eef3fa']} />
        <fog attach="fog" args={['#eef3fa', 45, 120]} />
        <ambientLight intensity={0.8} />
        <hemisphereLight args={['#dbeafe', '#94a3b8', 0.5]} />
        <directionalLight position={[12, 20, 8]} intensity={1.4} />
        <Ground showGrid={mapTiles.length === 0} />
        {mapTiles.map((tile) => (
          <MapTile key={tile.url} {...tile} />
        ))}
        <RouteLine points={layout.points} />
        {layout.zoneRings.map((ring, index) => (
          <ZonePrism key={index} ring={ring} />
        ))}
        {drone && <Drone position={drone.position} heading={drone.heading} />}
        <CameraRig target={target} orbit={{ azimuth, elevation, radius }} />
      </Canvas>
      <div className="view-hint">Drag to orbit · scroll to zoom · Map © OpenStreetMap contributors</div>
    </div>
  )
}
