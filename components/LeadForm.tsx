'use client'
import { useState } from 'react'
import { Check, MessageCircle } from 'lucide-react'
import { useT } from '@/lib/StaticTranslationProvider'
import { useLang } from '@/lib/LanguageContext'
import { getLeadContext } from '@/lib/leadContext'

const WHATSAPP_NUMBER = '971528892559'

type Status = 'idle' | 'sending' | 'sent' | 'fallback' | 'error'
type Channel = 'whatsapp' | 'telegram' | 'call'
const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'call',     label: 'lead.call' },
]

interface LeadFormProps {
  propertyName?: string
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'var(--input-bg)',
  border: '1px solid var(--border-c)',
  borderRadius: 2,
  padding: '0.65rem 0.8rem',
  fontFamily: 'var(--font-sans)',
  fontSize: '0.85rem',
  color: 'var(--t1)',
  outline: 'none',
  transition: 'border-color 0.2s',
}

export default function LeadForm({ propertyName }: LeadFormProps) {
  const tr = useT()
  const { lang } = useLang()
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [message, setMessage] = useState('')
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const [website, setWebsite] = useState('') // honeypot — люди его не видят
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  const whatsappText = [
    propertyName ? `${tr('lead.interestedIn')}: ${propertyName}` : '',
    `${tr('lead.name')}: ${name}`,
    `${tr('lead.contact')}: ${contact}`,
    message,
  ].filter(Boolean).join('\n')
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappText)}`

  const focus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { e.currentTarget.style.borderColor = 'var(--border-g)' }
  const blur  = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { e.currentTarget.style.borderColor = 'var(--border-c)' }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (status === 'sending') return
    setError('')
    setStatus('sending')
    try {
      const res = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, contact, message, website, channel,
          context: getLeadContext(),
          property: propertyName,
          page: window.location.href,
          lang,
        }),
      })
      if (res.ok) { setStatus('sent'); return }
      const data = await res.json().catch(() => ({})) as { error?: string }
      if (data.error === 'invalid') { setError(tr('lead.invalid')); setStatus('error'); return }
      if (data.error === 'rate_limited') { setError(tr('lead.rateLimited')); setStatus('error'); return }
      // Приём заявок не настроен или не доставлен — не теряем лида, отправляем через WhatsApp
      setStatus('fallback')
    } catch {
      setStatus('fallback')
    }
  }

  if (status === 'sent') {
    return (
      <div style={{ padding: '1.25rem 0', textAlign: 'center' }}>
        <div style={{
          width: 40, height: 40, borderRadius: '50%', margin: '0 auto 10px',
          background: 'rgba(42,157,143,0.12)', border: '1px solid rgba(42,157,143,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Check size={18} color="#2A9D8F" />
        </div>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '0.9rem', color: 'var(--t1)', margin: 0 }}>
          {tr('lead.sent')}
        </p>
      </div>
    )
  }

  if (status === 'fallback') {
    return (
      <div style={{ padding: '0.75rem 0', textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '0.85rem', color: 'var(--t2)', margin: '0 0 12px' }}>
          {tr('lead.fallback')}
        </p>
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          width: '100%', padding: '0.75rem',
          background: 'rgba(37,211,102,0.1)', border: '1px solid rgba(37,211,102,0.35)',
          color: '#25D366', textDecoration: 'none',
          fontFamily: 'var(--font-mono)', fontSize: '0.7rem', letterSpacing: '0.1em',
        }}>
          <MessageCircle size={14} />
          {tr('lead.sendWhatsApp')}
        </a>
      </div>
    )
  }

  const sending = status === 'sending'

  return (
    <form onSubmit={onSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{
        fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: '#A07820',
        letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 2,
      }}>
        {tr('lead.title')}
      </div>
      <input
        type="text" name="name" autoComplete="name" required maxLength={80}
        placeholder={tr('lead.name')} aria-label={tr('lead.name')}
        value={name} onChange={e => setName(e.target.value)}
        onFocus={focus} onBlur={blur} style={inputStyle}
      />
      <input
        type="text" name="contact" autoComplete="tel" inputMode="tel" required maxLength={80}
        placeholder={tr('lead.contact')} aria-label={tr('lead.contact')}
        value={contact} onChange={e => setContact(e.target.value)}
        onFocus={focus} onBlur={blur} style={inputStyle}
      />
      <div role="radiogroup" aria-label={tr('lead.channel')} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: 'var(--tm)', letterSpacing: '0.06em', marginRight: 2 }}>
          {tr('lead.channel')}
        </span>
        {CHANNELS.map(ch => {
          const active = channel === ch.id
          return (
            <button key={ch.id} type="button" role="radio" aria-checked={active} onClick={() => setChannel(ch.id)} style={{
              padding: '0.3rem 0.6rem', cursor: 'pointer', borderRadius: 2,
              background: active ? 'rgba(160,120,32,0.18)' : 'transparent',
              border: `1px solid ${active ? 'rgba(160,120,32,0.55)' : 'var(--border-c)'}`,
              color: active ? '#C9A96E' : 'var(--t2)',
              fontFamily: 'var(--font-mono)', fontSize: '0.6rem', letterSpacing: '0.06em',
            }}>
              {ch.label.startsWith('lead.') ? tr(ch.label) : ch.label}
            </button>
          )
        })}
      </div>
      <textarea
        name="message" rows={2} maxLength={1000}
        placeholder={propertyName ? `${tr('lead.interestedIn')}: ${propertyName}` : tr('lead.message')}
        aria-label={tr('lead.message')}
        value={message} onChange={e => setMessage(e.target.value)}
        onFocus={focus} onBlur={blur} style={{ ...inputStyle, resize: 'vertical', minHeight: 56 }}
      />
      {/* Honeypot: скрыто от людей, боты его заполняют */}
      <input
        type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
        value={website} onChange={e => setWebsite(e.target.value)}
        style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
      />
      {error && (
        <div role="alert" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.62rem', color: '#E07A5F' }}>
          {error}
        </div>
      )}
      <button type="submit" disabled={sending} style={{
        marginTop: 2, padding: '0.75rem',
        background: sending ? 'rgba(160,120,32,0.1)' : 'rgba(160,120,32,0.15)',
        border: '1px solid rgba(160,120,32,0.4)',
        color: '#C9A96E', cursor: sending ? 'default' : 'pointer',
        fontFamily: 'var(--font-mono)', fontSize: '0.7rem', letterSpacing: '0.1em',
        transition: 'background 0.2s',
      }}>
        {sending ? tr('lead.sending') : tr('lead.submit')}
      </button>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.55rem', color: 'var(--tm)', textAlign: 'center', letterSpacing: '0.04em' }}>
        {tr('lead.privacy')}
      </div>
    </form>
  )
}
