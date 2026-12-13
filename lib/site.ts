// Базовый адрес сайта для sitemap, robots и OG-метаданных.
// Когда подключишь свой домен — задай NEXT_PUBLIC_SITE_URL в Vercel (например https://armnair.am).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://armnair-next.vercel.app').replace(/\/+$/, '')

// URL-slug объекта: только буквы, цифры и дефисы, «&» превращается в «and».
export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
}

// Старое правило (пробелы → дефисы). Нужно, чтобы уже разосланные ссылки вида /property/a-&-b продолжали открываться.
export function legacySlug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-')
}

// Параметр маршрута может прийти как закодированным (%26), так и нет (&) — сравниваем в раскодированном виде
export function matchesSlug(name: string, param: string): boolean {
  let decoded = param
  try { decoded = decodeURIComponent(param) } catch { /* битый % — сравниваем как есть */ }
  return [toSlug(name), legacySlug(name)].some(slug => slug === decoded || slug === param)
}
