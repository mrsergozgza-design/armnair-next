import 'server-only'
import { unstable_cache } from 'next/cache'
import type { Complex, PricePoint, Unit } from '@/lib/types'
import { toSlug, matchesSlug } from '@/lib/site'
import {
  fetchComplexesFromSheets, fetchUnits, fetchSheetRows, fetchSheetPriceHistory, sheetImageUrl,
} from '@/lib/googleSheets'
import { loadStore, mutateStore, storeConfigured, type StoredComplex, type StoreDoc } from './store'

const AMD_PER_USD = 390
export const COMPLEXES_TAG = 'complexes'

// ─── Утилиты ─────────────────────────────────────────────────────────────────
/** "2025-01" → "01.2025" (так история цен показывалась раньше) */
function displayMonth(month: string): string {
  const m = month.match(/^(\d{4})-(\d{2})$/)
  return m ? `${m[2]}.${m[1]}` : month
}

/** "01.2025" / "1.2025" / "2025-01" / "2025-01-15" → "2025-01" */
export function normalizeMonth(input: string): string | null {
  const s = input.trim()
  let m = s.match(/^(\d{1,2})[./-](\d{4})$/)
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`
  m = s.match(/^(\d{4})[./-](\d{1,2})(?:[./-]\d{1,2})?$/)
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`
  return null
}

/**
 * Разбирает цену из таблицы: "1400000", "20 100 000", "1750000-2500000",
 * "Таунхаусы от 62 000 000 AMD, виллы до 261 000 000 AMD".
 */
export function parsePriceText(raw: string | undefined): { min: number | null; max: number | null; note: string } {
  const text = (raw ?? '').trim()
  if (!text) return { min: null, max: null, note: '' }
  const nums = (text.match(/\d[\d\s.,]*\d|\d/g) ?? [])
    .map(s => Number(s.replace(/[\s.,]/g, '')))
    .filter(n => Number.isFinite(n) && n > 0)
  const plain = /^[\d\s.,–-]+$/.test(text)
  if (nums.length === 0) return { min: null, max: null, note: text }
  const min = Math.min(...nums)
  const max = nums.length > 1 ? Math.max(...nums) : null
  return { min, max: max && max !== min ? max : null, note: plain ? '' : text }
}

export function splitImages(raw: string): string[] {
  return raw
    .split(/[,\n]|(?=https?:\/\/)/)
    .map(s => s.trim().match(/https?:\/\/[\x21-\x7E]+/)?.[0] ?? '')
    .filter(Boolean)
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

// ─── Публичное представление ─────────────────────────────────────────────────
/** Единственная точка, где запись из хранилища превращается в публичный объект. Комиссий и контактов тут нет. */
export function toPublic(c: StoredComplex): Complex {
  const priceAmd = c.price_amd ?? 0
  const images = c.images ?? []
  const history: PricePoint[] = [...(c.history ?? [])]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(p => ({ month: displayMonth(p.month), price: p.price_amd }))
  return {
    id: c.public_id || c.slug,
    slug: c.slug,
    name: c.name,
    developer: c.developer,
    district: c.district,
    price_amd: priceAmd,
    price_amd_max: c.price_amd_max ?? undefined,
    price_note: c.price_note || undefined,
    price_usd: Math.round(priceAmd / AMD_PER_USD),
    status: c.status || 'Available',
    tax_refund: c.tax_refund,
    yield: c.yield || '—',
    last_updated: c.price_checked_at || c.updated_at.slice(0, 10),
    price_checked_at: c.price_checked_at || undefined,
    lat: c.lat ?? 0,
    lng: c.lng ?? 0,
    history,
    description: c.description,
    presentation: c.presentation || undefined,
    image: images[0],
    images: images.length ? images : undefined,
    media_folder: c.media_folder || undefined,
    unit_type: c.unit_type || undefined,
    min_area: c.min_area || undefined,
    payment_plan: c.payment_plan || undefined,
    subway_station: c.subway_station || undefined,
    infrastructure: c.infrastructure || undefined,
    website: c.website || undefined,
    developer_logo: c.developer_logo || undefined,
    developer_description: c.developer_description || undefined,
  }
}

/** Данные из Google-таблицы (пока хранилище пустое): вычищаем внутренние поля. */
function stripInternal(c: Complex): Complex {
  const copy = { ...c, slug: c.slug ?? toSlug(c.name) } as Complex & Record<string, unknown>
  // Таблица уже не отдаёт эти поля, но на всякий случай вычищаем всё внутреннее
  for (const k of ['commission', 'contact', 'internal_notes']) delete copy[k]
  return copy
}

export type DataSource = 'store' | 'sheet'

async function readPublic(): Promise<{ complexes: Complex[]; units: Unit[]; source: DataSource }> {
  if (storeConfigured()) {
    const { doc } = await loadStore()
    if (doc.complexes.length > 0) {
      const published = doc.complexes
        .filter(c => c.published)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      return {
        complexes: published.map(toPublic),
        units: published.flatMap(c => (c.units ?? []).map(u => ({
          project_id: c.name, type: u.type, area_m2: u.area_m2,
          floor: u.floor || undefined, price_usd: u.price_usd, status: u.status,
        }))),
        source: 'store',
      }
    }
  }
  // Хранилище не подключено или ещё пустое — сайт работает на таблице, как раньше
  const [complexes, units] = await Promise.all([fetchComplexesFromSheets(), fetchUnits()])
  return { complexes: complexes.map(stripInternal), units, source: 'sheet' }
}

const readPublicCached = unstable_cache(readPublic, ['armnair-public-v1'], {
  revalidate: 60,
  tags: [COMPLEXES_TAG],
})

export async function getPublicComplexes(): Promise<Complex[]> {
  return (await readPublicCached()).complexes
}

export async function getPublicUnits(): Promise<Unit[]> {
  return (await readPublicCached()).units
}

export async function getPublicSource(): Promise<DataSource> {
  return (await readPublicCached()).source
}

export async function getPublicComplexBySlug(slugParam: string): Promise<Complex | null> {
  const all = await getPublicComplexes()
  let decoded = slugParam
  try { decoded = decodeURIComponent(slugParam) } catch { /* как есть */ }
  return all.find(c => c.slug === decoded || c.slug === slugParam)
    ?? all.find(c => matchesSlug(c.name, slugParam))
    ?? null
}

// ─── Админка ─────────────────────────────────────────────────────────────────
export async function adminListComplexes(): Promise<StoredComplex[]> {
  const { doc } = await loadStore()
  return [...doc.complexes].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
}

export async function adminGetComplex(id: number): Promise<StoredComplex | null> {
  const { doc } = await loadStore()
  return doc.complexes.find(c => c.id === id) ?? null
}

export type ComplexInput = Omit<StoredComplex,
  'id' | 'public_id' | 'price_checked_at' | 'history' | 'units' | 'created_at' | 'updated_at'
> & { mark_price_checked: boolean }

function uniqueSlug(doc: StoreDoc, wanted: string, selfId: number | null): string {
  const base = toSlug(wanted) || 'zhk'
  let slug = base
  for (let i = 2; doc.complexes.some(c => c.slug === slug && c.id !== selfId); i++) slug = `${base}-${i}`
  return slug
}

/** Создаёт или обновляет ЖК. Новая цена сама попадает в историю текущего месяца и ставит дату проверки. */
export async function adminSaveComplex(id: number | null, input: ComplexInput): Promise<number> {
  return mutateStore(doc => {
    const now = new Date().toISOString()
    const { mark_price_checked, ...fields } = input
    let target: StoredComplex
    if (id) {
      const found = doc.complexes.find(c => c.id === id)
      if (!found) throw new Error('ЖК не найден')
      target = found
    } else {
      target = {
        ...fields, id: doc.next_id++, public_id: null, price_checked_at: null,
        history: [], units: [], created_at: now, updated_at: now,
      }
      target.price_amd = null // ниже выставим и запишем в историю
      doc.complexes.push(target)
    }
    const priceChanged = fields.price_amd !== null && fields.price_amd !== target.price_amd
    Object.assign(target, fields, { slug: uniqueSlug(doc, fields.slug || fields.name, target.id), updated_at: now })
    if (priceChanged || mark_price_checked) target.price_checked_at = today()
    if (priceChanged && fields.price_amd) {
      const month = now.slice(0, 7)
      target.history = (target.history ?? []).filter(p => p.month !== month)
      target.history.push({ month, price_amd: fields.price_amd })
    }
    return target.id
  })
}

export async function adminDeleteComplex(id: number): Promise<void> {
  await mutateStore(doc => { doc.complexes = doc.complexes.filter(c => c.id !== id) })
}

export async function adminAddHistory(id: number, monthInput: string, price: number): Promise<void> {
  const month = normalizeMonth(monthInput)
  if (!month) throw new Error('Месяц пиши так: 01.2026')
  if (!(price > 0)) throw new Error('Цена должна быть больше нуля')
  await mutateStore(doc => {
    const c = doc.complexes.find(x => x.id === id)
    if (!c) throw new Error('ЖК не найден')
    c.history = (c.history ?? []).filter(p => p.month !== month)
    c.history.push({ month, price_amd: price })
    c.updated_at = new Date().toISOString()
  })
}

export async function adminDeleteHistory(id: number, month: string): Promise<void> {
  await mutateStore(doc => {
    const c = doc.complexes.find(x => x.id === id)
    if (c) c.history = (c.history ?? []).filter(p => p.month !== month)
  })
}

function legacyId(rawId: string, name: string): string {
  return `${rawId}-${name}`.toLowerCase()
    .replace(/[^a-zа-яё0-9\s-]/gi, '').trim()
    .replace(/\s+/g, '-').replace(/-+/g, '-').substring(0, 80)
}

/** Сырые строки таблицы → записи хранилища. Отдельно от сети, чтобы проверять тестом. */
export function sheetRowsToComplexes(
  rows: Record<string, string>[],
  priceHistory: Record<string, PricePoint[]>,
  units: Unit[],
): Omit<StoredComplex, 'id'>[] {
  const now = new Date().toISOString()
  const out: Omit<StoredComplex, 'id'>[] = []
  for (const r of rows) {
    const name = r['name']?.trim()
    if (!name) continue
    const price = parsePriceText(r['price_amd'])
    const rawImages = splitImages(r['main_images'] ?? '')
    const images = rawImages.map(u => sheetImageUrl(u)).filter((u): u is string => Boolean(u))
    const folderFromImages = rawImages.find(u => u.includes('/folders/'))
    const rawId = r['id']?.trim() ?? ''
    const lat = parseFloat(r['latitude'] ?? '')
    const lng = parseFloat(r['longitude'] ?? '')
    const tax = (r['tax_refund'] ?? '').trim().toLowerCase()
    const hKey = Object.keys(priceHistory).find(k => k.toLowerCase() === name.toLowerCase())
    const history = (hKey ? priceHistory[hKey] : [])
      .map(p => ({ month: normalizeMonth(p.month), price_amd: p.price }))
      .filter((p): p is { month: string; price_amd: number } => Boolean(p.month) && p.price_amd > 0)
    out.push({
      public_id: rawId ? legacyId(rawId, name) : null,
      slug: toSlug(name),
      name,
      developer: r['developer']?.trim() ?? '',
      district: (r['district'] ?? '').split('(')[0].trim(),
      status: r['status']?.trim() ?? '',
      tax_refund: ['да', 'true', '1', 'yes'].includes(tax),
      yield: r['yield']?.trim() ?? '',
      price_amd: price.min,
      price_amd_max: price.max,
      price_note: price.note,
      price_checked_at: null,
      payment_plan: r['payment_plan']?.trim() ?? '',
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      description: (r['description'] || r['описание'] || '').trim(),
      infrastructure: r['infrastructure']?.trim() ?? '',
      unit_type: r['unit_type']?.trim() ?? '',
      min_area: r['min_area']?.trim() ?? '',
      subway_station: r['subway_station']?.trim() ?? '',
      images,
      media_folder: r['media_folder_link']?.trim() || folderFromImages || '',
      presentation: r['presentation_link']?.trim() ?? '',
      website: r['website']?.trim() ?? '',
      developer_logo: r['developer_logo']?.trim() ?? '',
      developer_description: r['developer_description']?.trim() ?? '',
      published: true,
      sort_order: Number(rawId) || 0,
      commission: r['commission']?.trim() ?? '',
      contact: r['contact']?.trim() ?? '',
      internal_notes: '',
      history,
      units: units
        .filter(u => u.project_id.toLowerCase() === name.toLowerCase())
        .map(u => ({ type: u.type, area_m2: u.area_m2, floor: u.floor ?? '', price_usd: u.price_usd, status: u.status ?? '' })),
      created_at: now,
      updated_at: now,
    })
  }
  return out
}

/**
 * Переносит ЖК из Google-таблицы в хранилище. Уже перенесённые ЖК (тот же адрес страницы) не трогает,
 * чтобы повторный импорт не затёр правки из админки.
 */
export async function adminImportFromSheet(): Promise<{ added: number; skipped: number }> {
  const [rows, priceHistory, units] = await Promise.all([fetchSheetRows(), fetchSheetPriceHistory(), fetchUnits()])
  const incoming = sheetRowsToComplexes(rows, priceHistory, units)
  return mutateStore(doc => {
    let added = 0, skipped = 0
    // Приводим старые адреса страниц к новому правилу (без «&» и прочих знаков)
    for (const x of doc.complexes) {
      const clean = toSlug(x.slug)
      if (clean && clean !== x.slug && !doc.complexes.some(y => y.slug === clean)) x.slug = clean
    }
    for (const c of incoming) {
      if (doc.complexes.some(x => x.slug === c.slug)) { skipped++; continue }
      doc.complexes.push({ ...c, id: doc.next_id++ })
      added++
    }
    doc.imported_at = new Date().toISOString()
    return { added, skipped }
  })
}
