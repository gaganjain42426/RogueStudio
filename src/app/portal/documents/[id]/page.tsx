import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getPortalClient } from '@/lib/portal'
import { hashDocument } from '@/lib/documents-server'
import { isAwaitingSignature, type ClientDocument, type DocumentSignature } from '@/lib/documents'
import DocumentPaper from '@/components/DocumentPaper'
import SignPanel, { ViewTracker } from '@/components/portal/SignPanel'
import PrintButton from '../../invoices/[id]/PrintButton'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Document — Client Portal' }

export default async function PortalDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, client } = await getPortalClient()

  const { data } = await supabase
    .from('client_documents')
    .select('*')
    .eq('id', id)
    .eq('client_id', client.id)
    .neq('status', 'draft')
    .maybeSingle()
  if (!data) notFound()
  const doc = data as ClientDocument

  const { data: signatures } = await supabase
    .from('document_signatures')
    .select('*')
    .eq('document_id', doc.id)

  const awaiting = isAwaitingSignature(doc)

  return (
    <div className="document-page py-8 px-4 sm:px-6 max-w-3xl mx-auto">
      {doc.status === 'sent' && <ViewTracker id={doc.id} />}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-6">
        <Link href="/portal/documents" className="flex items-center gap-2 text-gray-400 hover:text-white text-sm">
          <ArrowLeft size={15} />
          Back to Documents
        </Link>
        <PrintButton />
      </div>

      {doc.status === 'signed' && (
        <p role="status" className="no-print bg-green-500/10 border border-green-500/20 text-green-400 text-sm rounded-2xl px-4 py-3 mb-6">
          You have signed this document. Use the button above to save a copy with its signing certificate.
        </p>
      )}
      {doc.status === 'void' && (
        <p className="no-print bg-white/5 text-gray-300 text-sm rounded-2xl px-4 py-3 mb-6">
          Rogue Studio cancelled this document. You don&apos;t need to do anything.
        </p>
      )}

      <DocumentPaper
        doc={doc}
        clientName={client.name}
        signatures={(signatures ?? []) as DocumentSignature[]}
        hashMatches={hashDocument(doc) === doc.content_hash}
      />

      {awaiting && doc.content_hash && <SignPanel id={doc.id} hash={doc.content_hash} />}
    </div>
  )
}
