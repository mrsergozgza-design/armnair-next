import { MapPin } from 'lucide-react'

// Плейсхолдер карты, пока грузится Leaflet (вместо текста «Loading map…»)
export default function MapSkeleton({ height = '100%' }: { height?: number | string }) {
  return (
    <div className="skeleton-pulse" aria-busy="true" style={{
      width: '100%', height,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <MapPin size={22} style={{ color: 'var(--tm)', opacity: 0.6 }} />
    </div>
  )
}
