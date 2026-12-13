'use client'

/**
 * Контекст поиска посетителя для заявки: откуда пришёл, что фильтровал, какие ЖК смотрел.
 * Хранится в sessionStorage браузера и уходит вместе с заявкой, чтобы в CRM было видно,
 * что человек искал. Сам посетитель ничего дополнительно не заполняет.
 */

const KEY = 'armnair_lead_ctx'
const MAX_VIEWED = 8

export interface SearchFilters {
  district?: string
  developer?: string
  max_price_usd?: number
  tax_refund?: string
  status?: string
  search?: string
}

export interface LeadContext {
  landing?: string           // первая страница визита
  referrer?: string          // откуда пришёл (домен)
  utm?: Record<string, string>
  filters?: SearchFilters    // последние фильтры каталога
  viewed?: string[]          // названия ЖК, которые открывал (последние сверху)
  first_seen?: string        // ISO время начала визита
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid']

function read(): LeadContext {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as LeadContext) : {}
  } catch {
    return {}
  }
}

function write(ctx: LeadContext) {
  try { sessionStorage.setItem(KEY, JSON.stringify(ctx)) } catch {}
}

/** Запоминает точку входа и UTM один раз за визит. Вызывать при загрузке любой страницы. */
export function trackLanding() {
  if (typeof window === 'undefined') return
  const ctx = read()
  if (ctx.first_seen) return
  const url = new URL(window.location.href)
  const utm: Record<string, string> = {}
  for (const k of UTM_KEYS) {
    const v = url.searchParams.get(k)
    if (v) utm[k] = v.slice(0, 120)
  }
  let referrer: string | undefined
  try {
    if (document.referrer) {
      const r = new URL(document.referrer)
      if (r.host !== url.host) referrer = r.host
    }
  } catch {}
  write({
    ...ctx,
    first_seen: new Date().toISOString(),
    landing: (url.pathname + url.search).slice(0, 300),
    referrer,
    utm: Object.keys(utm).length ? utm : undefined,
  })
}

/** Сохраняет текущие фильтры каталога (пустые значения отбрасываются). */
export function trackFilters(f: { district: string; developer: string; price: number; tax: string; status: string; search: string }) {
  const filters: SearchFilters = {}
  if (f.district) filters.district = f.district
  if (f.developer) filters.developer = f.developer
  if (f.price && f.price < 9_000_000) filters.max_price_usd = f.price
  if (f.tax) filters.tax_refund = f.tax
  if (f.status) filters.status = f.status
  if (f.search.trim()) filters.search = f.search.trim().slice(0, 80)
  const ctx = read()
  write({ ...ctx, filters: Object.keys(filters).length ? filters : undefined })
}

/** Отмечает просмотр ЖК. */
export function trackView(name: string | undefined) {
  if (!name) return
  const ctx = read()
  const viewed = [name, ...(ctx.viewed ?? []).filter(n => n !== name)].slice(0, MAX_VIEWED)
  write({ ...ctx, viewed })
}

export function getLeadContext(): LeadContext {
  return read()
}
