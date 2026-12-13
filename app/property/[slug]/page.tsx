import { notFound } from 'next/navigation'
import PropertyPageContent from '@/components/PropertyPageContent'
import { getPublicComplexBySlug } from '@/lib/server/complexes'
import { SITE_URL, toSlug } from '@/lib/site'

export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const property = await getPublicComplexBySlug(slug)
  if (!property) return { title: 'Not Found — ArmNair' }
  const canonicalSlug = property.slug || toSlug(property.name)
  return {
    title: `${property.name} — ArmNair`,
    description: property.description || `${property.name} — ${property.developer}, ${property.district}`,
    alternates: { canonical: `/property/${encodeURIComponent(canonicalSlug)}` },
    openGraph: {
      title: property.name,
      description: property.description,
      images: property.image ? [property.image] : [],
    },
  }
}

export default async function PropertyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const property = await getPublicComplexBySlug(slug)
  if (!property) notFound()
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ApartmentComplex',
    name: property.name,
    description: property.description || undefined,
    url: `${SITE_URL}/property/${encodeURIComponent(property.slug || toSlug(property.name))}`,
    image: property.images ?? (property.image ? [property.image] : undefined),
    address: { '@type': 'PostalAddress', addressLocality: 'Yerevan', addressRegion: property.district || undefined, addressCountry: 'AM' },
    geo: property.lat && property.lng ? { '@type': 'GeoCoordinates', latitude: property.lat, longitude: property.lng } : undefined,
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <PropertyPageContent property={property} />
    </>
  )
}
