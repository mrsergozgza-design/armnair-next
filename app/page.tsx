import type { Metadata } from 'next'
import HomeClient from '@/components/HomeClient'
import { getPublicComplexes } from '@/lib/server/complexes'
import { FALLBACK } from '@/lib/data'
import { SITE_URL, toSlug } from '@/lib/site'
import type { Complex } from '@/lib/types'

// Главная собирается на сервере: все ЖК уже в HTML, Google их видит.
// Обновляется раз в минуту или сразу после сохранения в админке.
export const revalidate = 60

export const metadata: Metadata = {
  title: 'ArmNair — новостройки Еревана с проверенными ценами',
  description: 'Все жилые комплексы Еревана: цены от застройщиков, история цен, рассрочка, карта. Подбор и сопровождение сделки.',
  alternates: { canonical: '/' },
}

function jsonLd(complexes: Complex[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Новостройки Еревана',
    itemListElement: complexes.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE_URL}/property/${encodeURIComponent(c.slug || toSlug(c.name))}`,
      name: c.name,
    })),
  }
}

export default async function Home() {
  let complexes: Complex[]
  try {
    complexes = await getPublicComplexes()
    if (complexes.length === 0) complexes = FALLBACK
  } catch (err) {
    console.error('[home] Не удалось загрузить ЖК:', err)
    complexes = FALLBACK
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(complexes)).replace(/</g, '\\u003c') }}
      />
      <HomeClient initialData={complexes} />
    </>
  )
}
