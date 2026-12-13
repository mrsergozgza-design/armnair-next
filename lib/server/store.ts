import 'server-only'
import { promises as fs } from 'fs'
import path from 'path'

/**
 * Хранилище данных портала: один JSON-документ.
 * - На Vercel: приватный Vercel Blob (переменная BLOB_READ_WRITE_TOKEN появляется сама,
 *   когда хранилище подключено к проекту). Файл закрыт: прочитать его можно только с токеном.
 * - Локально: файл из ARMNAIR_LOCAL_STORE (для разработки и тестов).
 * Ни ключей, ни данных в репозитории нет.
 */

export interface StoredPricePoint { month: string; price_amd: number }   // month = "2026-01"
export interface StoredUnit { type: string; area_m2: number; floor: string; price_usd: number; status: string }

export interface StoredComplex {
  id: number
  public_id: string | null
  slug: string
  name: string
  developer: string
  district: string
  status: string
  tax_refund: boolean
  yield: string
  price_amd: number | null
  price_amd_max: number | null
  price_note: string
  price_checked_at: string | null   // "2026-12-13"
  payment_plan: string
  lat: number | null
  lng: number | null
  description: string
  infrastructure: string
  unit_type: string
  min_area: string
  subway_station: string
  images: string[]
  media_folder: string
  presentation: string
  website: string
  developer_logo: string
  developer_description: string
  published: boolean
  sort_order: number
  // Внутренние поля: видны только в админке, никогда не попадают на сайт и в API
  commission: string
  contact: string
  internal_notes: string
  history: StoredPricePoint[]
  units: StoredUnit[]
  created_at: string
  updated_at: string
}

export interface StoreDoc {
  version: 1
  next_id: number
  complexes: StoredComplex[]
  imported_at?: string
}

const BLOB_PATH = 'armnair/db.json'

export function emptyDoc(): StoreDoc {
  return { version: 1, next_id: 1, complexes: [] }
}

export function storeConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.ARMNAIR_LOCAL_STORE)
}

export interface Loaded { doc: StoreDoc; etag: string | null }

async function blobApi() {
  return import('@vercel/blob')
}

export async function loadStore(): Promise<Loaded> {
  const local = process.env.ARMNAIR_LOCAL_STORE
  if (!process.env.BLOB_READ_WRITE_TOKEN && local) {
    try {
      const text = await fs.readFile(local, 'utf8')
      return { doc: JSON.parse(text) as StoreDoc, etag: String((await fs.stat(local)).mtimeMs) }
    } catch {
      return { doc: emptyDoc(), etag: null }
    }
  }
  const { get, head, BlobNotFoundError } = await blobApi()
  // etag берём из head(): это тот же формат, что ждёт put({ ifMatch }). Заголовок etag у get() отдаётся
  // через CDN в другом виде, и с ним каждая вторая запись падала как «конфликт».
  let etag: string | null = null
  try {
    etag = (await head(BLOB_PATH)).etag || null
  } catch (err) {
    if (err instanceof BlobNotFoundError) return { doc: emptyDoc(), etag: null }
    throw err
  }
  const res = await get(BLOB_PATH, { access: 'private', useCache: false })
  if (!res || res.statusCode !== 200 || !res.stream) return { doc: emptyDoc(), etag: null }
  const text = await new Response(res.stream).text()
  return { doc: JSON.parse(text) as StoreDoc, etag }
}

export class StoreConflictError extends Error {
  constructor() { super('Данные успели измениться в другой вкладке. Обнови страницу и повтори.') }
}

/** Пишет документ. etag защищает от одновременных правок из двух вкладок. */
export async function saveStore(doc: StoreDoc, etag: string | null): Promise<void> {
  const body = JSON.stringify(doc)
  const local = process.env.ARMNAIR_LOCAL_STORE
  if (!process.env.BLOB_READ_WRITE_TOKEN && local) {
    if (etag) {
      const current = String((await fs.stat(local).catch(() => ({ mtimeMs: 0 }))).mtimeMs)
      if (current !== etag) throw new StoreConflictError()
    }
    await fs.mkdir(path.dirname(local), { recursive: true })
    await fs.writeFile(local, body)
    return
  }
  const { put } = await blobApi()
  try {
    await put(BLOB_PATH, body, {
      access: 'private',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60,
      ...(etag ? { ifMatch: etag } : {}),
    })
  } catch (err) {
    const { BlobPreconditionFailedError } = await blobApi()
    if (etag && (err instanceof BlobPreconditionFailedError || /precondition|412/i.test(String(err)))) throw new StoreConflictError()
    throw err
  }
}

/** Прочитать → изменить → записать, с одной повторной попыткой при гонке. */
export async function mutateStore<T>(fn: (doc: StoreDoc) => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const { doc, etag } = await loadStore()
    const result = fn(doc)
    try {
      await saveStore(doc, etag)
      return result
    } catch (err) {
      if (err instanceof StoreConflictError && attempt === 0) continue
      throw err
    }
  }
}
