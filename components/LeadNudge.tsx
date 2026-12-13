'use client'
import { X } from 'lucide-react'
import { useT } from '@/lib/StaticTranslationProvider'

interface Props {
  open: boolean
  onClose: () => void
  onPick: () => void
}

// Мягкое предложение подбора: показывается один раз за сессию,
// после того как человек посмотрел несколько ЖК.
export default function LeadNudge({ open, onClose, onPick }: Props) {
  const tr = useT()
  if (!open) return null
  return (
    <div
      role="dialog"
      aria-live="polite"
      style={{
        position: 'fixed', left: 16, right: 16, bottom: 88, zIndex: 8500,
        maxWidth: 380, marginLeft: 'auto',
        background: 'var(--bg2, #141414)', border: '1px solid rgba(160,120,32,0.4)',
        boxShadow: '0 10px 30px rgba(0,0,0,0.35)', padding: '1rem 1rem 0.9rem',
      }}
    >
      <button
        type="button" onClick={onClose} aria-label="close"
        style={{ position: 'absolute', top: 8, right: 8, background: 'none', border: 'none', color: 'var(--t2)', cursor: 'pointer' }}
      >
        <X size={16} />
      </button>
      <div style={{ fontFamily: 'var(--font-display, serif)', fontSize: '1.05rem', color: 'var(--t1, #fff)', marginBottom: 6, paddingRight: 20 }}>
        {tr('lead.nudgeTitle')}
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--t2)', lineHeight: 1.45, marginBottom: 12 }}>
        {tr('lead.nudgeText')}
      </div>
      <button
        type="button" onClick={onPick}
        style={{
          width: '100%', background: 'rgba(160,120,32,0.15)', border: '1px solid rgba(160,120,32,0.4)',
          color: '#C9A96E', cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: '0.72rem',
          letterSpacing: '0.1em', padding: '0.7rem',
        }}
      >
        {tr('lead.nudgeCta')}
      </button>
    </div>
  )
}
