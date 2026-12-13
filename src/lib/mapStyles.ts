// Base map layers the user can switch between, for the 2D map and the 3D ground.
export type MapStyleId = 'streets' | 'terrain' | 'satellite' | 'dark'

export interface MapStyle {
  id: MapStyleId
  name: string
  url: string
  attributionHtml: string
  attributionShort: string
  maxZoom: number
  subdomains?: string
}

export const MAP_STYLES: MapStyle[] = [
  {
    id: 'streets',
    name: 'Streets',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attributionHtml: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    attributionShort: 'Map © OpenStreetMap contributors',
    maxZoom: 19,
  },
  {
    id: 'terrain',
    name: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attributionHtml:
      'Map data &copy; OpenStreetMap contributors, SRTM · Style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    attributionShort: 'Map © OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
    subdomains: 'abc',
  },
  {
    id: 'satellite',
    name: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attributionHtml: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    attributionShort: 'Imagery © Esri',
    maxZoom: 19,
  },
  {
    id: 'dark',
    name: 'Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attributionHtml:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    attributionShort: 'Map © OpenStreetMap · CARTO',
    maxZoom: 20,
    subdomains: 'abcd',
  },
]

export const DEFAULT_MAP_STYLE_ID: MapStyleId = 'streets'

export function mapStyleById(id: MapStyleId): MapStyle {
  return MAP_STYLES.find((style) => style.id === id) ?? MAP_STYLES[0]
}
