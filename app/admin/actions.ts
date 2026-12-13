'use server'
import { redirect } from 'next/navigation'
import { revalidatePath, updateTag } from 'next/cache'
import { requireAdmin } from '@/lib/server/admin'
import {
  COMPLEXES_TAG, adminSaveComplex, adminDeleteComplex, adminAddHistory, adminDeleteHistory,
  adminImportFromSheet, type ComplexInput,
} from '@/lib/server/complexes'

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim()
}

function numOrNull(fd: FormData, key: string): number | null {
  const raw = str(fd, key).replace(/[\s,]/g, '')
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function refresh() {
  updateTag(COMPLEXES_TAG)
  revalidatePath('/', 'layout')
}

function back(path: string, msg: string, kind: 'ok' | 'err' = 'ok'): never {
  redirect(`${path}?${kind}=${encodeURIComponent(msg)}`)
}

export async function saveComplexAction(formData: FormData) {
  await requireAdmin()
  const idRaw = str(formData, 'id')
  const id = idRaw && idRaw !== 'new' ? Number(idRaw) : null
  const name = str(formData, 'name')
  const here = `/admin/complex/${idRaw || 'new'}`
  if (!name) back(here, 'Нужно название ЖК', 'err')

  const input: ComplexInput = {
    name,
    slug: str(formData, 'slug'),
    developer: str(formData, 'developer'),
    district: str(formData, 'district'),
    status: str(formData, 'status'),
    tax_refund: formData.get('tax_refund') === 'on',
    yield: str(formData, 'yield'),
    price_amd: numOrNull(formData, 'price_amd'),
    price_amd_max: numOrNull(formData, 'price_amd_max'),
    price_note: str(formData, 'price_note'),
    mark_price_checked: formData.get('mark_price_checked') === 'on',
    payment_plan: str(formData, 'payment_plan'),
    lat: numOrNull(formData, 'lat'),
    lng: numOrNull(formData, 'lng'),
    description: str(formData, 'description'),
    infrastructure: str(formData, 'infrastructure'),
    unit_type: str(formData, 'unit_type'),
    min_area: str(formData, 'min_area'),
    subway_station: str(formData, 'subway_station'),
    images: str(formData, 'images').split(/\s*\n\s*/).filter(u => /^https?:\/\//.test(u)),
    media_folder: str(formData, 'media_folder'),
    presentation: str(formData, 'presentation'),
    website: str(formData, 'website'),
    developer_logo: str(formData, 'developer_logo'),
    developer_description: str(formData, 'developer_description'),
    published: formData.get('published') === 'on',
    sort_order: numOrNull(formData, 'sort_order') ?? 0,
    commission: str(formData, 'commission'),
    contact: str(formData, 'contact'),
    internal_notes: str(formData, 'internal_notes'),
  }
  let savedId: number
  try {
    savedId = await adminSaveComplex(id, input)
  } catch (err) {
    back(here, err instanceof Error ? err.message : 'Не удалось сохранить', 'err')
  }
  refresh()
  back(`/admin/complex/${savedId}`, 'Сохранено. На сайте обновится в течение минуты.')
}

export async function deleteComplexAction(formData: FormData) {
  await requireAdmin()
  const id = Number(str(formData, 'id'))
  if (str(formData, 'confirm') !== 'УДАЛИТЬ') back(`/admin/complex/${id}`, 'Чтобы удалить, впиши УДАЛИТЬ', 'err')
  await adminDeleteComplex(id)
  refresh()
  back('/admin', 'ЖК удалён')
}

export async function addHistoryAction(formData: FormData) {
  await requireAdmin()
  const id = Number(str(formData, 'id'))
  try {
    await adminAddHistory(id, str(formData, 'month'), numOrNull(formData, 'price') ?? 0)
  } catch (err) {
    back(`/admin/complex/${id}`, err instanceof Error ? err.message : 'Ошибка', 'err')
  }
  refresh()
  back(`/admin/complex/${id}`, 'Точка истории цен сохранена')
}

export async function deleteHistoryAction(formData: FormData) {
  await requireAdmin()
  const id = Number(str(formData, 'id'))
  await adminDeleteHistory(id, str(formData, 'month'))
  refresh()
  back(`/admin/complex/${id}`, 'Точка истории цен удалена')
}

export async function importFromSheetAction() {
  await requireAdmin()
  let msg: string
  try {
    const r = await adminImportFromSheet()
    msg = `Перенесено ЖК: ${r.added}. Уже были в базе: ${r.skipped}.`
  } catch (err) {
    back('/admin', `Таблица не прочиталась: ${err instanceof Error ? err.message : 'ошибка'}`, 'err')
  }
  refresh()
  back('/admin', msg)
}
