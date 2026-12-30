import Link from 'next/link'
import { getPortalClient } from '@/lib/portal'
import {
  KIND_LABEL,
  STATUS_STYLE,
  clientStatusLabel,
  formatDateTime,
  isAwaitingSignature,
  type ClientDocument,
} from '@/lib/documents'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Documents — Client Portal' }

export default async function PortalDocumentsPage() {
  const { supabase, client } = await getPortalClient()
  const { data, error } = await supabase
    .from('client_documents')
    .select('id, kind, title, version, status, requires_signature, sent_at, signed_at')
    .eq('client_id', client.id)
    .neq('status', 'draft')
    .order('sent_at', { ascending: false })

  const docs = (data ?? []) as ClientDocument[]

  return (
    <div className="p-6 md:p-8 max-w-[900px]">
      <h1 className="text-2xl font-bold text-white mb-1">Documents</h1>
      <p className="text-sm text-gray-500 mb-6">Your proposals, contracts and guides from Rogue Studio.</p>

      {error ? (
        <p className="text-sm text-red-400">Your documents could not be loaded. Please try again later.</p>
      ) : docs.length === 0 ? (
        <p className="bg-[#1c1b1b] rounded-2xl text-sm text-gray-500 p-8 text-center">No documents yet.</p>
      ) : (
        <ul className="space-y-3">
          {docs.map((doc) => (
            <li key={doc.id}>
              <Link
                href={`/portal/documents/${doc.id}`}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 bg-[#1c1b1b] hover:bg-[#242323] rounded-2xl p-5 transition-colors"
              >
                <span className="min-w-0">
                  <span className="block text-white font-medium">{doc.title}</span>
                  <span className="block text-xs text-gray-500 mt-1">
                    {KIND_LABEL[doc.kind]} · Version {doc.version} ·{' '}
                    {doc.signed_at ? `Signed ${formatDateTime(doc.signed_at)}` : `Received ${formatDateTime(doc.sent_at)}`}
                  </span>
                </span>
                <span className="flex items-center gap-4">
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${isAwaitingSignature(doc) ? STATUS_STYLE.viewed : STATUS_STYLE[doc.status]}`}>
                    {clientStatusLabel(doc)}
                  </span>
                  <span className="text-sm text-[#fa5c1b] font-medium">
                    {isAwaitingSignature(doc) ? 'Read and sign' : 'View'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
