import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/documents-server'
import { KIND_LABEL, STATUS_STYLE, formatDateTime, type ClientDocument } from '@/lib/documents'
import { createDocument } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Documents — Admin' }

const INPUT = 'w-full bg-[#0e0e0e] border border-white/10 rounded-md px-3 py-2 text-sm text-white'

export default async function AdminDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  await requireAdmin()
  const { error: formError } = await searchParams
  const db = createAdminClient()

  const [{ data, error }, { data: clients }] = await Promise.all([
    db
      .from('client_documents')
      .select('id, client_id, kind, title, version, status, is_test, sent_at, viewed_at, signed_at')
      .order('created_at', { ascending: false }),
    db.from('clients').select('id, name').order('name'),
  ])

  if (error) {
    return (
      <div className="p-8 text-sm text-gray-300 max-w-xl">
        <h1 className="text-2xl font-bold text-white mb-3">Documents</h1>
        <p>
          Documents could not be loaded. If this is the first time, run{' '}
          <code className="text-orange-300">supabase/client-documents.sql</code> in the Supabase SQL editor.
        </p>
        <p className="text-gray-500 mt-2">{error.message}</p>
      </div>
    )
  }

  const docs = (data ?? []) as ClientDocument[]
  const clientName = new Map((clients ?? []).map((c) => [c.id as string, c.name as string]))

  return (
    <div className="p-6 md:p-8 max-w-[1100px]">
      <h1 className="text-2xl font-bold text-white mb-6">Documents</h1>

      <form action={createDocument} className="bg-[#1c1b1b] rounded-2xl p-6 mb-8">
        <h2 className="font-semibold text-white mb-4">New document</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="text-xs text-gray-400 space-y-1.5">
            <span className="block">Client</span>
            <select name="client_id" required defaultValue="" className={INPUT}>
              <option value="" disabled>Choose a client</option>
              {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-400 space-y-1.5">
            <span className="block">Title</span>
            <input name="title" required maxLength={200} className={INPUT} />
          </label>
          <label className="text-xs text-gray-400 space-y-1.5">
            <span className="block">Start from</span>
            <select name="source" className={INPUT}>
              <option value="">Blank document</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  Copy of {d.title} v{d.version} ({clientName.get(d.client_id)})
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button className="bg-[#fa5c1b] hover:bg-orange-500 text-[#1a0800] text-sm font-semibold px-5 py-2 rounded-md">
              Create draft
            </button>
          </div>
        </div>
        {formError && <p role="alert" className="text-sm text-red-400 mt-4">{formError}</p>}
      </form>

      {docs.length === 0 ? (
        <p className="text-sm text-gray-500">No documents yet. Create a draft above.</p>
      ) : (
        <div className="bg-[#1c1b1b] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-left text-xs text-gray-500">
                {['Document', 'Client', 'Status', 'Sent', 'Opened', 'Signed'].map((h) => (
                  <th key={h} className="font-medium px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className="border-b border-white/5 last:border-0 text-gray-400">
                  <td className="px-5 py-3">
                    <Link href={`/admin/documents/${d.id}`} className="text-white hover:text-[#fa5c1b] font-medium">
                      {d.title}
                    </Link>
                    <span className="block text-xs text-gray-500">
                      {KIND_LABEL[d.kind]} · v{d.version}{d.is_test ? ' · Test' : ''}
                    </span>
                  </td>
                  <td className="px-5 py-3">{clientName.get(d.client_id)}</td>
                  <td className="px-5 py-3">
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium capitalize ${STATUS_STYLE[d.status]}`}>{d.status}</span>
                  </td>
                  <td className="px-5 py-3 text-xs">{formatDateTime(d.sent_at)}</td>
                  <td className="px-5 py-3 text-xs">{formatDateTime(d.viewed_at)}</td>
                  <td className="px-5 py-3 text-xs">{formatDateTime(d.signed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
