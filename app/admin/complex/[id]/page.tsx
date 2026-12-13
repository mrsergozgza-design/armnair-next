import { notFound } from 'next/navigation'
import { adminGetComplex } from '@/lib/server/complexes'
import type { StoredComplex } from '@/lib/server/store'
import { saveComplexAction, deleteComplexAction, addHistoryAction, deleteHistoryAction } from '../../actions'
import Flash from '../../Flash'

const EMPTY: Partial<StoredComplex> = { published: true, tax_refund: false, images: [], history: [], sort_order: 0 }

const input = 'w-full rounded border px-2 py-1.5 text-sm'
const label = 'block text-xs text-neutral-600 mb-1'

function Text({ name, title, value, area, hint }: { name: string; title: string; value?: string | number | null; area?: boolean; hint?: string }) {
  return (
    <label className="block">
      <span className={label}>{title}</span>
      {area
        ? <textarea name={name} defaultValue={value ?? ''} rows={4} className={input} />
        : <input name={name} defaultValue={value ?? ''} className={input} />}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </label>
  )
}

export default async function ComplexPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const isNew = id === 'new'
  const found = isNew ? null : await adminGetComplex(Number(id))
  if (!isNew && !found) notFound()
  const c = found ?? EMPTY

  return (
    <div className="space-y-8">
      <Flash ok={sp.ok} err={sp.err} />
      <h1 className="text-2xl">{isNew ? 'Новый ЖК' : c.name}</h1>
      {!isNew && c.slug && (
        <p className="text-sm text-neutral-600">Страница на сайте: <a className="underline" href={`/property/${c.slug}`} target="_blank" rel="noreferrer">/property/{c.slug}</a></p>
      )}

      <form action={saveComplexAction} className="space-y-6">
        <input type="hidden" name="id" value={isNew ? 'new' : String(c.id)} />

        <section className="grid gap-3 rounded border bg-white p-4 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-medium">Основное</h2>
          <Text name="name" title="Название *" value={c.name} />
          <Text name="slug" title="Адрес страницы (латиницей)" value={c.slug} hint="Пусто = из названия" />
          <Text name="developer" title="Застройщик" value={c.developer} />
          <Text name="district" title="Район" value={c.district} />
          <Text name="status" title="Статус (строится, сдан...)" value={c.status} />
          <Text name="yield" title="Доходность" value={c.yield} />
          <Text name="unit_type" title="Типы квартир" value={c.unit_type} />
          <Text name="min_area" title="Площадь от" value={c.min_area} />
          <Text name="subway_station" title="Метро" value={c.subway_station} />
          <Text name="sort_order" title="Порядок (меньше = выше)" value={c.sort_order} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tax_refund" defaultChecked={c.tax_refund} /> Возврат подоходного</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={c.published} /> Показывать на сайте</label>
        </section>

        <section className="grid gap-3 rounded border bg-white p-4 sm:grid-cols-2">
          <h2 className="sm:col-span-2 font-medium">Цена</h2>
          <Text name="price_amd" title="Цена за м² от, AMD" value={c.price_amd} hint="На сайте показывается как ֏/м². Новая цена сама попадёт в историю за этот месяц" />
          <Text name="price_amd_max" title="Цена за м² до, AMD" value={c.price_amd_max} />
          <div className="sm:col-span-2"><Text name="price_note" title="Комментарий к цене (виден на сайте)" value={c.price_note} /></div>
          <Text name="payment_plan" title="Рассрочка" value={c.payment_plan} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="mark_price_checked" /> Цену проверил сегодня {c.price_checked_at ? `(прошлая проверка ${c.price_checked_at})` : ''}
          </label>
        </section>

        <section className="grid gap-3 rounded border bg-white p-4">
          <h2 className="font-medium">Описание и фото</h2>
          <Text name="description" title="Описание" value={c.description} area />
          <Text name="infrastructure" title="Инфраструктура" value={c.infrastructure} area />
          <Text name="images" title="Фото: по одной ссылке на строку" value={(c.images ?? []).join('\n')} area />
          <div className="grid gap-3 sm:grid-cols-2">
            <Text name="media_folder" title="Папка с медиа" value={c.media_folder} />
            <Text name="presentation" title="Презентация" value={c.presentation} />
            <Text name="website" title="Сайт ЖК" value={c.website} />
            <Text name="lat" title="Широта" value={c.lat} />
            <Text name="lng" title="Долгота" value={c.lng} />
          </div>
        </section>

        <section className="grid gap-3 rounded border bg-white p-4">
          <h2 className="font-medium">Застройщик</h2>
          <Text name="developer_logo" title="Логотип (ссылка)" value={c.developer_logo} />
          <Text name="developer_description" title="О застройщике" value={c.developer_description} area />
        </section>

        <section className="grid gap-3 rounded border border-amber-300 bg-amber-50 p-4">
          <h2 className="font-medium">Только для тебя (на сайт не попадает)</h2>
          <Text name="commission" title="Комиссия" value={c.commission} />
          <Text name="contact" title="Контакт у застройщика" value={c.contact} />
          <Text name="internal_notes" title="Заметки" value={c.internal_notes} area />
        </section>

        <button className="rounded bg-neutral-900 px-4 py-2 text-white">Сохранить</button>
      </form>

      {!isNew && (
        <>
          <section className="rounded border bg-white p-4">
            <h2 className="mb-3 font-medium">История цен</h2>
            <table className="mb-3 text-sm">
              <tbody>
                {[...(c.history ?? [])].sort((a, b) => a.month.localeCompare(b.month)).map(p => (
                  <tr key={p.month}>
                    <td className="pr-4">{p.month}</td>
                    <td className="pr-4">{p.price_amd.toLocaleString('ru-RU')} AMD</td>
                    <td>
                      <form action={deleteHistoryAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="month" value={p.month} />
                        <button className="text-red-700 underline">убрать</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form action={addHistoryAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={c.id} />
              <label><span className={label}>Месяц (2026-11 или 11.2026)</span><input name="month" className={input} /></label>
              <label><span className={label}>Цена за м², AMD</span><input name="price" className={input} /></label>
              <button className="rounded border px-3 py-1.5 text-sm">Добавить точку</button>
            </form>
          </section>

          <section className="rounded border border-red-200 bg-white p-4">
            <form action={deleteComplexAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={c.id} />
              <label><span className={label}>Удалить ЖК насовсем: впиши УДАЛИТЬ</span><input name="confirm" className={input} /></label>
              <button className="rounded border border-red-400 px-3 py-1.5 text-sm text-red-700">Удалить</button>
            </form>
          </section>
        </>
      )}
    </div>
  )
}
