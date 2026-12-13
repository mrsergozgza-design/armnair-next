import Link from 'next/link'
import { adminListComplexes } from '@/lib/server/complexes'
import { storeConfigured } from '@/lib/server/store'
import { importFromSheetAction } from './actions'
import Flash from './Flash'

function fmt(n: number | null) {
  return n ? n.toLocaleString('ru-RU') : '—'
}

function ageDays(date: string | null) {
  if (!date) return null
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000)
}

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams
  if (!storeConfigured()) {
    return <p className="text-red-700">Хранилище не подключено к проекту. Сайт пока работает из Google-таблицы.</p>
  }
  const list = await adminListComplexes()
  return (
    <div>
      <Flash ok={sp.ok} err={sp.err} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">ЖК в базе: {list.length}</h1>
        <form action={importFromSheetAction}>
          <button className="rounded bg-neutral-900 px-3 py-2 text-sm text-white">
            Перенести новые ЖК из Google-таблицы
          </button>
        </form>
      </div>
      {list.length === 0 ? (
        <p className="text-neutral-600">База пустая, сайт показывает ЖК из таблицы. Нажми кнопку выше, чтобы перенести их сюда.</p>
      ) : (
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-100 text-left">
              <tr>
                <th className="px-3 py-2">ЖК</th>
                <th className="px-3 py-2">Район</th>
                <th className="px-3 py-2">Цена за м², AMD</th>
                <th className="px-3 py-2">Цена проверена</th>
                <th className="px-3 py-2">На сайте</th>
              </tr>
            </thead>
            <tbody>
              {list.map(c => {
                const age = ageDays(c.price_checked_at)
                return (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2"><Link className="underline" href={`/admin/complex/${c.id}`}>{c.name}</Link></td>
                    <td className="px-3 py-2">{c.district || '—'}</td>
                    <td className="px-3 py-2">{fmt(c.price_amd)}</td>
                    <td className={`px-3 py-2 ${age === null || age > 30 ? 'text-red-700' : ''}`}>
                      {c.price_checked_at ?? 'не проверена'}{age !== null && age > 30 ? ` (${age} дн.)` : ''}
                    </td>
                    <td className="px-3 py-2">{c.published ? 'да' : 'скрыт'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
