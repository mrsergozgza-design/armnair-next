import 'server-only'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

/**
 * Вход в админку без пароля.
 * Админка открывается только на preview-сборках Vercel. Они закрыты Vercel Authentication:
 * открыть их может только тот, кто вошёл в аккаунт Vercel, которому принадлежит проект.
 * На боевом сайте (production) /admin просто не существует — 404.
 * Предохранитель: Vercel после входа ставит cookie _vercel_jwt. Если защиту preview когда-нибудь
 * отключат, cookie не будет и админка тоже закроется.
 */
export async function isAdminAllowed(): Promise<boolean> {
  if (process.env.NODE_ENV === 'development') return true
  if (process.env.VERCEL_ENV !== 'preview') return false
  const jar = await cookies()
  return Boolean(jar.get('_vercel_jwt')?.value)
}

export async function requireAdmin(): Promise<void> {
  if (!(await isAdminAllowed())) notFound()
}
