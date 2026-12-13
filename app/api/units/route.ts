import { NextResponse } from 'next/server'
import { getPublicUnits } from '@/lib/server/complexes'

export const revalidate = 60

export async function GET() {
  try {
    return NextResponse.json({ units: await getPublicUnits() })
  } catch (err) {
    console.error('[/api/units] Ошибка:', err)
    return NextResponse.json({ units: [] })
  }
}
