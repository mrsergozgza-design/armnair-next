import type { MetadataRoute } from 'next'
import { getPublicComplexes } from '@/lib/server/complexes'
import { SITE_URL, toSlug } from '@/lib/site'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
  ]
  try {
    const complexes = await getPublicComplexes()
    const seen = new Set<string>()
    for (const c of complexes) {
      if (!c.name) continue
      const slug = c.slug || toSlug(c.name)
      if (!slug || seen.has(slug)) continue
      seen.add(slug)
      const updated = c.price_checked_at || c.last_updated
      entries.push({
        url: `${SITE_URL}/property/${encodeURIComponent(slug)}`,
        lastModified: updated && !Number.isNaN(Date.parse(updated)) ? new Date(updated) : now,
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    }
  } catch (err) {
    console.error('[sitemap] Не удалось загрузить объекты:', err)
  }
  return entries
}
