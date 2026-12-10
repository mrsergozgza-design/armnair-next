import { NextResponse } from 'next/server'

/**
 * Приём заявок с сайта.
 *
 * Куда уходит заявка — настраивается переменными окружения в Vercel (код менять не нужно):
 *   TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID — сообщение в Telegram (бот → твой чат/группа)
 *   LEAD_WEBHOOK_URL                      — JSON POST в CRM или любой вебхук (Make, n8n, своя CRM)
 *   LEAD_WEBHOOK_SECRET (необязательно)   — уйдёт в заголовке X-Lead-Secret
 *
 * Если ничего не задано — отвечаем 503 { error: 'not_configured' },
 * и форма на сайте сама открывает WhatsApp с уже заполненным текстом, чтобы лид не потерялся.
 */

export const dynamic = 'force-dynamic'

interface LeadPayload {
  name: string
  contact: string
  message: string
  property?: string
  page?: string
  lang?: string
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

function formatText(lead: LeadPayload): string {
  return [
    '🏠 Новая заявка ArmNair',
    `Имя: ${lead.name}`,
    `Контакт: ${lead.contact}`,
    lead.property ? `Объект: ${lead.property}` : '',
    lead.message ? `Сообщение: ${lead.message}` : '',
    lead.page ? `Страница: ${lead.page}` : '',
    lead.lang ? `Язык: ${lead.lang}` : '',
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
    body: JSON.stringify({ source: 'armnair.site', created_at: new Date().toISOString(), ...lead }),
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
    return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 })
  }

  const results = await Promise.allSettled(jobs)
  const delivered = results.some(r => r.status === 'fulfilled')
  results.forEach(r => { if (r.status === 'rejected') console.error('[/api/lead] Ошибка доставки:', r.reason) })

  if (!delivered) return NextResponse.json({ ok: false, error: 'delivery_failed' }, { status: 502 })
  return NextResponse.json({ ok: true })
}
