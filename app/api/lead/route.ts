import { NextResponse } from 'next/server'

/**
 * Приём заявок с сайта.
 *
 * Куда уходит заявка — настраивается переменными окружения в Vercel (код менять не нужно):
 *   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID — сообщение в Telegram (бот → твой чат/группа)
 *   LEAD_WEBHOOK_URL                      — JSON POST в CRM или любой вебхук (Make, n8n, своя CRM)
 *   LEAD_WEBHOOK_SECRET (необязательно)   — уйдёт в заголовке X-Lead-Secret
 *
 * В вебхук уходит готовый к CRM лид: source «Arinayi», рынок «Ереван», телефон/telegram/email
 * разобраны из поля контакта, а в request/notes — что человек искал (ЖК, фильтры, откуда пришёл).
 *
 * Если ничего не задано — отвечаем 503 { error: 'not_configured' },
 * и форма на сайте сама открывает WhatsApp с уже заполненным текстом, чтобы лид не потерялся.
 */

export const dynamic = 'force-dynamic'

const SOURCE = 'Arinayi'
const CHANNELS = ['whatsapp', 'telegram', 'call'] as const
type Channel = typeof CHANNELS[number]
const CHANNEL_LABEL: Record<Channel, string> = { whatsapp: 'WhatsApp', telegram: 'Telegram', call: 'Звонок' }

interface SearchContext {
  landing?: string
  referrer?: string
  utm?: Record<string, string>
  filters?: Record<string, string | number>
  viewed?: string[]
  first_seen?: string
}

interface LeadPayload {
  name: string
  contact: string
  message: string
  channel?: Channel
  property?: string
  page?: string
  lang?: string
  context: SearchContext
}

const MAX = { name: 80, contact: 80, message: 1000, property: 120, page: 300, lang: 5 }

// Простейшая защита от спама: не больше 5 заявок с одного IP за 10 минут (в рамках одного инстанса)
const WINDOW_MS = 10 * 60 * 1000
const LIMIT = 5
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return recent.length > LIMIT
}

function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

// Телефон (от 6 цифр), Telegram-ник (@username) или email
function isValidContact(v: string): boolean {
  return v.replace(/\D/g, '').length >= 6 || /^@\w{3,}$/.test(v) || /^\S+@\S+\.\S+$/.test(v)
}

// Контекст поиска приходит из браузера — принимаем только ожидаемые поля и короткие строки
function cleanContext(raw: unknown): SearchContext {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  const ctx: SearchContext = {}
  const landing = clean(r.landing, 300); if (landing) ctx.landing = landing
  const referrer = clean(r.referrer, 120); if (referrer) ctx.referrer = referrer
  const first = clean(r.first_seen, 40); if (first) ctx.first_seen = first
  if (r.utm && typeof r.utm === 'object') {
    const utm: Record<string, string> = {}
    for (const [k, v] of Object.entries(r.utm as Record<string, unknown>).slice(0, 8)) {
      if (/^[a-z_]{2,20}$/.test(k)) { const c = clean(v, 120); if (c) utm[k] = c }
    }
    if (Object.keys(utm).length) ctx.utm = utm
  }
  if (r.filters && typeof r.filters === 'object') {
    const f: Record<string, string | number> = {}
    for (const k of ['district', 'developer', 'tax_refund', 'status', 'search']) {
      const c = clean((r.filters as Record<string, unknown>)[k], 80); if (c) f[k] = c
    }
    const price = Number((r.filters as Record<string, unknown>).max_price_usd)
    if (Number.isFinite(price) && price > 0 && price < 1e8) f.max_price_usd = Math.round(price)
    if (Object.keys(f).length) ctx.filters = f
  }
  if (Array.isArray(r.viewed)) {
    const viewed = r.viewed.map(v => clean(v, 120)).filter(Boolean).slice(0, 8)
    if (viewed.length) ctx.viewed = viewed
  }
  return ctx
}

// Разбор поля «Телефон, WhatsApp или Telegram» на отдельные поля CRM
function splitContact(contact: string): { phone?: string; telegram?: string; email?: string } {
  const v = contact.trim()
  if (/^\S+@\S+\.\S+$/.test(v)) return { email: v }
  if (/^@\w{3,}$/.test(v)) return { telegram: v }
  const tme = v.match(/t\.me\/(\w{3,})/i); if (tme) return { telegram: '@' + tme[1] }
  const digits = v.replace(/\D/g, '')
  if (digits.length >= 6) return { phone: (v.trim().startsWith('+') ? '+' : '') + digits }
  return {}
}

const FILTER_LABEL: Record<string, string> = {
  district: 'район', developer: 'застройщик', max_price_usd: 'бюджет до $', tax_refund: 'возврат налога',
  status: 'статус', search: 'поиск',
}

// Одна строка «что искал» для карточки лида
function searchSummary(lead: LeadPayload): string {
  const parts: string[] = []
  if (lead.property) parts.push(`ЖК ${lead.property}`)
  const f = lead.context.filters
  if (f) parts.push(Object.entries(f).map(([k, v]) => `${FILTER_LABEL[k] ?? k}: ${k === 'max_price_usd' ? Number(v).toLocaleString('en-US') : v}`).join(', '))
  const viewed = (lead.context.viewed ?? []).filter(n => n !== lead.property)
  if (viewed.length) parts.push(`смотрел: ${viewed.join(', ')}`)
  if (lead.message) parts.push(`«${lead.message}»`)
  return parts.join(' · ') || 'Общая заявка с сайта'
}

function sourceLine(ctx: SearchContext): string {
  const utm = ctx.utm ? Object.entries(ctx.utm).map(([k, v]) => `${k}=${v}`).join(' ') : ''
  return [ctx.referrer ? `пришёл с ${ctx.referrer}` : 'прямой заход', utm, ctx.landing ? `вход: ${ctx.landing}` : '']
    .filter(Boolean).join(' · ')
}

function formatText(lead: LeadPayload): string {
  return [
    `🏠 Новая заявка ${SOURCE}`,
    `Имя: ${lead.name}`,
    `Контакт: ${lead.contact}`,
    lead.channel ? `Ответить в: ${CHANNEL_LABEL[lead.channel]}` : '',
    `Что искал: ${searchSummary(lead)}`,
    `Источник: ${sourceLine(lead.context)}`,
    lead.page ? `Страница заявки: ${lead.page}` : '',
    lead.lang ? `Язык сайта: ${lead.lang}` : '',
  ].filter(Boolean).join('\n')
}

async function sendTelegram(lead: LeadPayload, token: string, chatId: string) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: formatText(lead), disable_web_page_preview: true }),
  })
  if (!res.ok) throw new Error(`Telegram ${res.status}`)
}

async function sendWebhook(lead: LeadPayload, url: string, secret?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (secret) headers['X-Lead-Secret'] = secret
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      // Поля в формате NS CRM (upsert_lead)
      source: SOURCE,
      market: 'Ереван',
      type: 'Покупатель',
      stage: 'Новый',
      priority: 'hot',
      name: lead.name,
      ...splitContact(lead.contact),
      request: searchSummary(lead).slice(0, 500),
      notes: formatText(lead),
      // Сырые данные заявки
      contact: lead.contact,
      preferred_channel: lead.channel,
      message: lead.message,
      property: lead.property,
      page: lead.page,
      lang: lead.lang,
      context: lead.context,
      created_at: new Date().toISOString(),
    }),
  })
  if (!res.ok) throw new Error(`Webhook ${res.status}`)
}

export async function POST(req: Request) {
  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'bad_request' }, { status: 400 })
  }

  // Honeypot: скрытое поле, которое заполняют только боты
  if (clean(body.website, 200)) return NextResponse.json({ ok: true })

  const lead: LeadPayload = {
    name: clean(body.name, MAX.name),
    contact: clean(body.contact, MAX.contact),
    message: clean(body.message, MAX.message),
    property: clean(body.property, MAX.property) || undefined,
    page: clean(body.page, MAX.page) || undefined,
    lang: clean(body.lang, MAX.lang) || undefined,
    channel: CHANNELS.includes(body.channel as Channel) ? body.channel as Channel : undefined,
    context: cleanContext(body.context),
  }

  if (lead.name.length < 2 || !isValidContact(lead.contact)) {
    return NextResponse.json({ ok: false, error: 'invalid' }, { status: 422 })
  }

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  if (rateLimited(ip)) {
    return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 })
  }

  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID
  const webhook = process.env.LEAD_WEBHOOK_URL

  const jobs: Promise<void>[] = []
  if (token && chatId) jobs.push(sendTelegram(lead, token, chatId))
  if (webhook) jobs.push(sendWebhook(lead, webhook, process.env.LEAD_WEBHOOK_SECRET))

  if (jobs.length === 0) {
    console.warn('[/api/lead] Получатель заявок не настроен (TELEGRAM_* / LEAD_WEBHOOK_URL)')
    // Резерв: заявка остаётся в логах Vercel, её можно восстановить по тегу [LEAD_BACKUP]
    console.error('[LEAD_BACKUP] not_configured', JSON.stringify(lead))
    return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 })
  }

  const results = await Promise.allSettled(jobs)
  const delivered = results.some(r => r.status === 'fulfilled')
  results.forEach(r => { if (r.status === 'rejected') console.error('[/api/lead] Ошибка доставки:', r.reason) })

  if (!delivered) {
    console.error('[LEAD_BACKUP] delivery_failed', JSON.stringify(lead))
    return NextResponse.json({ ok: false, error: 'delivery_failed' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
