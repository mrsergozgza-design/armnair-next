import type { MetadataRoute } from 'next'
import { fetchComplexesFromSheets } from '@/lib/googleSheets'
import { SITE_URL, toSlug } from '@/lib/site'

// Пересобираем карту сайта раз в час — новые ЖК из Google Sheets попадут в неё автоматически.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
  ]

  try {
    const complexes = await fetchComplexesFromSheets()
    const seen = new Set<string>()
    for (const c of complexes) {
      if (!c.name) continue
      const slug = toSlug(c.name)
      if (!slug || seen.has(slug)) continue
      seen.add(slug)
      entries.push({
        url: `${SITE_URL}/property/${encodeURIComponent(slug)}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    }
  } catch (err) {
    // Таблица недоступна — отдаём хотя бы главную, чтобы sitemap не падал
    console.error('[sitemap] Не удалось загрузить объекты:', err)
  }

  return entries
}
