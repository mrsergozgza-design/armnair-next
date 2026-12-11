// Базовый адрес сайта для sitemap, robots и OG-метаданных.
// Когда подключишь свой домен — задай NEXT_PUBLIC_SITE_URL в Vercel (например https://armnair.am).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://armnair-next.vercel.app').replace(/\/+$/, '')

// URL-slug объекта: то же правило, что и раньше в app/property/[slug] и в PropertyModal.
export function toSlug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, '-')
}

// Параметр маршрута может прийти как закодированным (%26), так и нет (&) — сравниваем в раскодированном виде
export function matchesSlug(name: string, param: string): boolean {
  let decoded = param
  try { decoded = decodeURIComponent(param) } catch { /* битый % — сравниваем как есть */ }
  const slug = toSlug(name)
  return slug === decoded || slug === param
}
