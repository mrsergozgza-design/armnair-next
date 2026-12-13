import { NextResponse } from 'next/server'
import { getPublicComplexes } from '@/lib/server/complexes'
import { FALLBACK } from '@/lib/data'

export const revalidate = 60

// Только публичные поля: комиссии и контакты сюда не попадают.
export async function GET() {
  try {
    const complexes = await getPublicComplexes()
    if (complexes.length === 0) {
      return NextResponse.json({ complexes: FALLBACK, source: 'fallback-empty' })
    }
    return NextResponse.json({ complexes })
  } catch (err) {
    console.error('[/api/properties] Ошибка:', err)
    return NextResponse.json({ complexes: FALLBACK, source: 'fallback-error' })
  }
}
