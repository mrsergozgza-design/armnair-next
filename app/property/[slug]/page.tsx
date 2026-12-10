import { fetchComplexesFromSheets } from '@/lib/googleSheets'
import { notFound } from 'next/navigation'
import PropertyPageContent from '@/components/PropertyPageContent'
import { toSlug, matchesSlug } from '@/lib/site'

export const revalidate = 60

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const complexes = await fetchComplexesFromSheets()
  const property = complexes.find(c => matchesSlug(c.name, slug))
  if (!property) return { title: 'Not Found — ArmNair' }
  return {
    title: `${property.name} — ArmNair`,
    description: property.description || `${property.name} — ${property.developer}, ${property.district}`,
    alternates: { canonical: `/property/${encodeURIComponent(toSlug(property.name))}` },
    openGraph: {
      title: property.name,
      description: property.description,
      images: property.image ? [property.image] : [],
    },
  }
}

export default async function PropertyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const complexes = await fetchComplexesFromSheets()
  const property = complexes.find(c => matchesSlug(c.name, slug))
  if (!property) notFound()
  return <PropertyPageContent property={property} />
}
