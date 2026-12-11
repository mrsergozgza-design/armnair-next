// Скелетон страницы объекта — показывается мгновенно, пока сервер тянет данные из Google Sheets
function Bar({ w = '100%', h = 12, mb = 0 }: { w?: number | string; h?: number; mb?: number }) {
  return <div className="skeleton-pulse" style={{ width: w, height: h, borderRadius: 2, marginBottom: mb }} />
}

export default function PropertyLoading() {
  return (
    <div aria-busy="true" style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '1.25rem 1.5rem 0' }}>
        <Bar w={90} h={10} />
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', padding: '0 1.5rem 3rem' }}>
        {/* Hero */}
        <div className="skeleton-pulse" style={{ height: 280, borderRadius: 4, marginTop: '1rem', marginBottom: '1.5rem' }} />

        {/* Название и застройщик */}
        <Bar w="55%" h={30} mb={10} />
        <Bar w="35%" h={12} mb={24} />

        {/* Метрики */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12,
          paddingBottom: '1.25rem', marginBottom: '1.5rem',
          borderBottom: '1px solid var(--border-c)',
        }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <Bar w="60%" h={9} mb={8} />
              <Bar w="80%" h={22} />
            </div>
          ))}
        </div>

        {/* Две колонки: описание / график */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 }}>
          <div>
            <Bar w="30%" h={9} mb={12} />
            <Bar h={12} mb={8} />
            <Bar h={12} mb={8} />
            <Bar w="85%" h={12} mb={8} />
            <Bar w="70%" h={12} mb={24} />
            <div className="skeleton-pulse" style={{ height: 200, borderRadius: 4 }} />
          </div>
          <div>
            <Bar w="30%" h={9} mb={12} />
            <div className="skeleton-pulse" style={{ height: 180, borderRadius: 4, marginBottom: 16 }} />
            <Bar w="40%" h={9} mb={10} />
            <Bar h={10} mb={8} />
            <Bar h={10} mb={8} />
            <Bar h={10} mb={20} />
            <div className="skeleton-pulse" style={{ height: 42, borderRadius: 2 }} />
          </div>
        </div>
      </div>
    </div>
  )
}
