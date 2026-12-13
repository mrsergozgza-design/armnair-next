import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/server/admin'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Админка ArmNair',
  robots: { index: false, follow: false },
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin()
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900" style={{ fontFamily: 'var(--font-sans), system-ui, sans-serif' }}>
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/admin" className="text-lg font-medium">ArmNair · админка</Link>
          <div className="flex gap-4 text-sm">
            <Link href="/admin/complex/new" className="underline">+ Новый ЖК</Link>
            <a href="/" target="_blank" rel="noreferrer" className="underline">Сайт</a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  )
}
