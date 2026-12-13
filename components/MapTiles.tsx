'use client'
import { TileLayer } from 'react-leaflet'

// Подложка карты Esri Canvas (светлая и тёмная), работает без ключа.
// Раньше была CARTO basemaps, но она стала отдавать заглушку «API KEY REQUIRED».
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
const ATTRIBUTION = 'Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors'

export default function MapTiles({ theme = 'light' }: { theme?: 'light' | 'dark' }) {
  const base = theme === 'dark' ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base'
  const labels = theme === 'dark' ? 'World_Dark_Gray_Reference' : 'World_Light_Gray_Reference'
  return (
    <>
      <TileLayer key={`b-${theme}`} url={`${ESRI}/${base}/MapServer/tile/{z}/{y}/{x}`} attribution={ATTRIBUTION} maxNativeZoom={16} maxZoom={19} />
      <TileLayer key={`l-${theme}`} url={`${ESRI}/${labels}/MapServer/tile/{z}/{y}/{x}`} maxNativeZoom={16} maxZoom={19} />
    </>
  )
}
