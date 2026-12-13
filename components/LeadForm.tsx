'use client'
import { useEffect, useState } from 'react'
import { Check, MessageCircle, Send, Clock } from 'lucide-react'
import { useT } from '@/lib/StaticTranslationProvider'
import { useLang } from '@/lib/LanguageContext'
import { getLeadContext } from '@/lib/leadContext'

const WHATSAPP_NUMBER = '971528892559'
const TELEGRAM_USER = 'NazaryanDubai'
// Неотправленная заявка ждёт в браузере и уходит повторно при следующем открытии формы
const PENDING_KEY = 'armnair_pending_lead'

type Status = 'idle' | 'sending' | 'sent' | 'fallback' | 'error'
type Channel = 'whatsapp' | 'telegram' | 'call'
const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'call',     label: 'lead.call' },
]

// Коды стран: Армения первой, дальше основные страны диаспоры и релокантов
const COUNTRY_CODES = [
  { code: '+374', label: '🇦🇲 +374' },
  { code: '+7',   label: '🇷🇺 +7' },
  { code: '+971', label: '🇦🇪 +971' },
  { code: '+1',   label: '🇺🇸 +1' },
  { code: '+44',  label: '🇬🇧 +44' },
  { code: '+33',  label: '🇫🇷 +33' },
  { code: '+49',  label: '🇩🇪 +49' },
  { code: '+995', label: '🇬🇪 +995' },
  { code: '+380', label: '🇺🇦 +380' },
  { code: '',     label: '🌐 +…' },
]

interface LeadFormProps {
  propertyName?: string
  /** Чем человек интересуется (например «Цены и планировки») — уходит в заявку */
  intent?: string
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

function postLead(payload: object): Promise<Response> {
  return fetch('/api/lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

function savePending(payload: object) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(payload)) } catch {}
}

export default function LeadForm({ propertyName, intent }: LeadFormProps) {
  const tr = useT()
  const { lang } = useLang()
  const [name, setName] = useState('')
  const [countryCode, setCountryCode] = useState('+374')
  const [phone, setPhone] = useState('')
  const [tgUser, setTgUser] = useState('')
  const [message, setMessage] = useState('')
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const [website, setWebsite] = useState('') // honeypot — люди его не видят
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  // Повторная отправка заявки, которая не дошла в прошлый раз
  useEffect(() => {
    let raw: string | null = null
    try { raw = localStorage.getItem(PENDING_KEY) } catch {}
    if (!raw) return
    let payload: object
    try { payload = JSON.parse(raw) } catch { localStorage.removeItem(PENDING_KEY); return }
    postLead({ ...payload, resent: true })
      .then(res => { if (res.ok || res.status === 422) localStorage.removeItem(PENDING_KEY) })
      .catch(() => {})
  }, [])

  const isTelegram = channel === 'telegram'
  const tgClean = tgUser.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@+/, '')
  const contact = isTelegram ? (tgClean ? '@' + tgClean : '') : `${countryCode}${phone.replace(/[^\d]/g, '')}`

  const subject = propertyName
    ? `${tr('lead.interestedIn')}: ${propertyName}${intent ? ` (${intent})` : ''}`
    : intent || ''
  const messengerText = [subject, name ? `${tr('lead.name')}: ${name}` : '', message].filter(Boolean).join('\n')
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(messengerText)}`
  const telegramHref = `https://t.me/${TELEGRAM_USER}?text=${encodeURIComponent(messengerText)}`

  type Focusable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  const focus = (e: React.FocusEvent<Focusable>) => { e.currentTarget.style.borderColor = 'var(--border-g)' }
  const blur  = (e: React.FocusEvent<Focusable>) => { e.currentTarget.style.borderColor = 'var(--border-c)' }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (status === 'sending') return
    setError('')
    const contactOk = isTelegram ? tgClean.length >= 3 : phone.replace(/\D/g, '').length >= 6
    if (name.trim().length < 2 || !contactOk) {
      setError(tr('lead.invalid')); setStatus('error'); return
    }
    setStatus('sending')
    const payload = {
      name, contact, website, channel,
      message: [intent, message].filter(Boolean).join(' · '),
      property: propertyName,
      page: window.location.href,
      lang,
      context: getLeadContext(),
    }
    try {
      const res = await postLead(payload)
      if (res.ok) { setStatus('sent'); return }
      const data = await res.json().catch(() => ({})) as { error?: string }
      if (data.error === 'invalid') { setError(tr('lead.invalid')); setStatus('error'); return }
      if (data.error === 'rate_limited') { setError(tr('lead.rateLimited')); setStatus('error'); return }
      // Сервер не доставил: заявка ждёт в браузере для повторной отправки, плюс сразу даём мессенджер
      savePending(payload)
      setStatus('fallback')
    } catch {
      savePending(payload)
      setStatus('fallback')
    }
  }

  const messengerButtons = (
    <div style={{ display: 'flex', gap: 8 }}>
      <a href={whatsappHref} target="_blank" rel="noopener noreferrer" style={{
        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: '0.7rem', background: 'rgba(37,211,102,0.1)', border: '1px solid rgba(37,211,102,0.35)',
        color: '#25D366', textDecoration: 'none',
        fontFamily: 'var(--font-mono)', fontSize: '0.64rem', letterSpacing: '0.08em',
      }}>
        <MessageCircle size={14} /> WHATSAPP
      </a>
      <a href={telegramHref} target="_blank" rel="noopener noreferrer" style={{
        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: '0.7rem', background: 'rgba(42,171,238,0.08)', border: '1px solid rgba(42,171,238,0.3)',
        color: '#2AABEE', textDecoration: 'none',
        fontFamily: 'var(--font-mono)', fontSize: '0.64rem', letterSpacing: '0.08em',
      }}>
        <Send size={14} /> TELEGRAM
      </a>
    </div>
  )

  if (status === 'sent') {
    return (
      <div style={{ padding: '1rem 0', textAlign: 'center' }}>
        <div style={{
          width: 40, height: 40, borderRadius: '50%', margin: '0 auto 10px',
          background: 'rgba(42,157,143,0.12)', border: '1px solid rgba(42,157,143,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Check size={18} color="#2A9D8F" />
        </div>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '0.9rem', color: 'var(--t1)', margin: '0 0 4px' }}>
          {tr('lead.sent')}
        </p>
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6rem', color: 'var(--tm)', margin: '0 0 12px', letterSpacing: '0.04em' }}>
          {tr('lead.faster')}
        </p>
        {messengerButtons}
      </div>
    )
  }

  if (status === 'fallback') {
    return (
      <div style={{ padding: '0.75rem 0', textAlign: 'center' }}>
        <p style={{ fontFamily: 'var(--font-sans)', fontSize: '0.85rem', color: 'var(--t2)', margin: '0 0 12px' }}>
          {tr('lead.fallback')}
        </p>
        {messengerButtons}
      </div>
    )
  }

  const sending = status === 'sending'

  return (
    <form onSubmit={onSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', color: '#A07820', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          {intent || tr('lead.title')}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'var(--font-mono)', fontSize: '0.56rem', color: '#2A9D8F', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
          <Clock size={11} /> {tr('lead.fastReply')}
        </span>
      </div>
      <input
        type="text" name="name" autoComplete="name" required maxLength={80}
        placeholder={tr('lead.name')} aria-label={tr('lead.name')}
        value={name} onChange={e => setName(e.target.value)}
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
      {isTelegram ? (
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--tm)', fontSize: '0.85rem' }}>@</span>
          <input
            type="text" name="telegram" autoComplete="off" required maxLength={40}
            placeholder={tr('lead.tgPlaceholder')} aria-label="Telegram"
            value={tgUser} onChange={e => setTgUser(e.target.value)}
            onFocus={focus} onBlur={blur} style={{ ...inputStyle, paddingLeft: 24 }}
          />
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            name="country" aria-label={tr('lead.country')} value={countryCode}
            onChange={e => setCountryCode(e.target.value)}
            onFocus={focus} onBlur={blur} style={{ ...inputStyle, width: 'auto', flex: '0 0 auto', paddingRight: 4 }}
          >
            {COUNTRY_CODES.map(c => <option key={c.label} value={c.code}>{c.label}</option>)}
          </select>
          <input
            type="tel" name="phone" autoComplete="tel-national" inputMode="tel" required maxLength={20}
            placeholder={countryCode ? tr('lead.phone') : tr('lead.phoneFull')} aria-label={tr('lead.phone')}
            value={phone} onChange={e => setPhone(e.target.value)}
            onFocus={focus} onBlur={blur} style={{ ...inputStyle, flex: 1, minWidth: 0 }}
          />
        </div>
      )}
      <textarea
        name="message" rows={2} maxLength={1000}
        placeholder={subject || tr('lead.message')}
        aria-label={tr('lead.message')}
        value={message} onChange={e => setMessage(e.target.value)}
        onFocus={focus} onBlur={blur} style={{ ...inputStyle, resize: 'vertical', minHeight: 48 }}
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
        marginTop: 2, padding: '0.8rem',
        background: sending ? 'rgba(160,120,32,0.12)' : 'rgba(160,120,32,0.22)',
        border: '1px solid rgba(160,120,32,0.55)',
        color: '#C9A96E', cursor: sending ? 'default' : 'pointer',
        fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.1em',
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
