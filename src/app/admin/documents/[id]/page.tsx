import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashDocument, requireAdmin } from '@/lib/documents-server'
import {
  KIND_LABEL,
  STATUS_STYLE,
  formatDateTime,
  type ClientDocument,
  type DocumentSignature,
} from '@/lib/documents'
import DocumentPaper from '@/components/DocumentPaper'
import PrintButton from '@/app/portal/invoices/[id]/PrintButton'
import { createDocument, deleteDraft, saveDocument, voidDocument } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Document — Admin' }

const INPUT = 'w-full bg-[#0e0e0e] border border-white/10 rounded-md px-3 py-2 text-sm text-white'
const SECONDARY = 'border border-white/15 hover:bg-white/5 text-gray-200 text-sm font-medium px-4 py-2 rounded-md'

export default async function AdminDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  await requireAdmin()
  const [{ id }, { error }] = await Promise.all([params, searchParams])
  const db = createAdminClient()

  const { data } = await db.from('client_documents').select('*').eq('id', id).maybeSingle()
  if (!data) notFound()
  const doc = data as ClientDocument

  const [{ data: client }, { data: signatures }] = await Promise.all([
    db.from('clients').select('name, portal_email').eq('id', doc.client_id).single(),
    db.from('document_signatures').select('*').eq('document_id', doc.id),
  ])

  const isDraft = doc.status === 'draft'

  return (
    <div className="document-page p-6 md:p-8 max-w-4xl">
      <div className="no-print">
        <Link href="/admin/documents" className="inline-flex items-center gap-2 text-gray-400 hover:text-white text-sm mb-5">
          <ArrowLeft size={15} />
          Back to Documents
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-bold text-white">{doc.title}</h1>
            <p className="text-sm text-gray-400 mt-1">
              {client?.name} · Version {doc.version}{' '}
              <span className={`ml-2 text-xs px-2.5 py-1 rounded-full font-medium capitalize ${STATUS_STYLE[doc.status]}`}>{doc.status}</span>
            </p>
          </div>
          {!isDraft && (
            <div className="flex flex-wrap gap-3">
              {(doc.status === 'sent' || doc.status === 'viewed') && (
                <form action={voidDocument}>
                  <input type="hidden" name="id" value={doc.id} />
                  <button className={SECONDARY}>Cancel document</button>
                </form>
              )}
              <form action={createDocument}>
                <input type="hidden" name="source" value={doc.id} />
                <input type="hidden" name="newVersion" value="1" />
                <button className={SECONDARY}>New version</button>
              </form>
              <PrintButton />
            </div>
          )}
        </div>

        {error && <p role="alert" className="text-sm text-red-400 mb-5">{error}</p>}

        {!client?.portal_email && (
          <p className="text-sm text-orange-300 mb-5">
            This client has no portal login yet, so they can&apos;t open this document.
          </p>
        )}

        {isDraft ? (
          <>
            <form action={saveDocument} className="bg-[#1c1b1b] rounded-2xl p-6 space-y-5 mb-3">
              <input type="hidden" name="id" value={doc.id} />
              <div className="grid sm:grid-cols-[2fr_1fr] gap-4">
                <label className="text-xs text-gray-400 space-y-1.5">
                  <span className="block">Title</span>
                  <input name="title" required maxLength={200} defaultValue={doc.title} className={INPUT} />
                </label>
                <label className="text-xs text-gray-400 space-y-1.5">
                  <span className="block">Type</span>
                  <select name="kind" defaultValue={doc.kind} className={INPUT}>
                    {Object.entries(KIND_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-xs text-gray-400 space-y-1.5">
                <span className="block">Document text. Use ## for headings, ### for subheadings, - for bullets, **bold**, and | a | b | for tables.</span>
                <textarea name="body" rows={22} defaultValue={doc.body} className={`${INPUT} font-mono leading-relaxed`} />
              </label>
              <label className="block text-xs text-gray-400 space-y-1.5">
                <span className="block">My Plan summary (contracts only). Use # for a section, then one &quot;Label: value&quot; per line.</span>
                <textarea name="plan" rows={10} defaultValue={doc.plan} className={`${INPUT} font-mono leading-relaxed`} />
              </label>
              <div className="flex flex-wrap gap-6 text-sm text-gray-300">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="requires_signature" defaultChecked={doc.requires_signature} className="accent-[#fa5c1b]" />
                  Client must sign
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="is_test" defaultChecked={doc.is_test} className="accent-[#fa5c1b]" />
                  Mark as test
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button name="intent" value="save" className={SECONDARY}>Save draft</button>
                <button name="intent" value="send" className="bg-[#fa5c1b] hover:bg-orange-500 text-[#1a0800] text-sm font-semibold px-5 py-2 rounded-md">
                  Send to client
                </button>
                <span className="text-xs text-gray-500">Sending locks the text and shows it in the client&apos;s portal. No email is sent.</span>
              </div>
            </form>
            <form action={deleteDraft} className="mb-8">
              <input type="hidden" name="id" value={doc.id} />
              <button className="text-sm text-gray-500 hover:text-red-400 px-2 py-1">Delete draft</button>
            </form>
            <h2 className="text-white font-semibold mb-3">Preview of the saved draft</h2>
          </>
        ) : (
          <p className="text-sm text-gray-400 mb-6">
            Sent {formatDateTime(doc.sent_at)} · Opened {formatDateTime(doc.viewed_at)} · Signed {formatDateTime(doc.signed_at)}
          </p>
        )}
      </div>

      <DocumentPaper
        doc={doc}
        clientName={client?.name ?? ''}
        signatures={(signatures ?? []) as DocumentSignature[]}
        hashMatches={hashDocument(doc) === doc.content_hash}
      />
    </div>
  )
}
