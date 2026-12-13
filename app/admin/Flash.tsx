export default function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null
  return (
    <div className={`mb-4 rounded border px-3 py-2 text-sm ${err ? 'border-red-300 bg-red-50 text-red-800' : 'border-green-300 bg-green-50 text-green-800'}`}>
      {err || ok}
    </div>
  )
}
