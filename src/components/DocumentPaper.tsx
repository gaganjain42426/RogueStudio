/* eslint-disable @next/next/no-img-element -- signatures are inline data URLs */
import { Fragment, type ReactNode } from 'react'
import {
  KIND_LABEL,
  formatDateTime,
  type ClientDocument,
  type DocumentSignature,
} from '@/lib/documents'

function inline(text: string): ReactNode {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 === 1 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>
  )
}

const cells = (line: string) =>
  line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

/**
 * Renders the document text format:
 * "## heading", "### subheading", "- bullet", "| a | b |" table rows
 * (a "|---|" row makes the row above it a header), **bold**, and paragraphs.
 */
function renderBody(body: string): ReactNode[] {
  const lines = body.split(/\r?\n/)
  const out: ReactNode[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i].trim()
    const key = i
    if (!line) {
      i++
    } else if (line.startsWith('### ')) {
      out.push(<h3 key={key} className="font-semibold text-gray-900 mt-5 mb-2 break-after-avoid">{inline(line.slice(4))}</h3>)
      i++
    } else if (line.startsWith('## ')) {
      out.push(<h2 key={key} className="text-lg font-bold text-gray-900 mt-8 mb-2 break-after-avoid">{inline(line.slice(3))}</h2>)
      i++
    } else if (line.startsWith('- ')) {
      const items: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('- ')) items.push(lines[i++].trim().slice(2))
      out.push(
        <ul key={key} className="list-disc pl-5 space-y-1.5 my-2">
          {items.map((item, n) => <li key={n}>{inline(item)}</li>)}
        </ul>
      )
    } else if (line.startsWith('|')) {
      const rows: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(lines[i++].trim())
      const hasHeader = rows.length > 1 && /^\|[\s:|-]+\|$/.test(rows[1])
      const bodyRows = hasHeader ? rows.slice(2) : rows
      out.push(
        <table key={key} className="w-full my-4 border border-gray-200 border-collapse">
          {hasHeader && (
            <thead>
              <tr className="bg-gray-100">
                {cells(rows[0]).map((c, n) => (
                  <th key={n} className="text-left font-semibold px-3 py-2 border border-gray-200">{inline(c)}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {bodyRows.map((row, r) => (
              <tr key={r} className="break-inside-avoid">
                {cells(row).map((c, n) => (
                  <td
                    key={n}
                    className={`px-3 py-2 border border-gray-200 ${!hasHeader && n === 0 ? 'font-semibold bg-gray-50 w-1/3' : ''}`}
                  >
                    {inline(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
    } else {
      out.push(<p key={key} className="my-2">{inline(line)}</p>)
      i++
    }
  }
  return out
}

function SignatureBlock({ heading, signature }: { heading: string; signature?: DocumentSignature }) {
  return (
    <div className="border border-gray-200 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">{heading}</p>
      {signature ? (
        <>
          <img src={signature.signature_image} alt={`Signature of ${signature.signer_name}`} className="h-16 max-w-full object-contain object-left" />
          <p className="font-semibold text-gray-900 mt-2">{signature.signer_name}</p>
          <p className="text-xs text-gray-500">{formatDateTime(signature.signed_at)}</p>
        </>
      ) : (
        <p className="text-gray-400 h-16 flex items-end">Not signed yet</p>
      )}
    </div>
  )
}

export default function DocumentPaper({
  doc,
  clientName,
  signatures,
  hashMatches,
}: {
  doc: ClientDocument
  clientName: string
  signatures: DocumentSignature[]
  /** Whether the current text still produces the fingerprint that was signed. */
  hashMatches: boolean
}) {
  const clientSignature = signatures.find((s) => s.party === 'client')

  return (
    <>
      <style>{`
        @media print {
          nav, footer, aside, .no-print { display: none !important; }
          .fixed            { position: static !important; }
          .inset-0          { inset: auto !important; }
          .overflow-hidden, .overflow-y-auto { overflow: visible !important; }
          .document-page, .document-page * { max-width: none; }
          .document-page    { padding: 0 !important; }
          .document-paper   { padding: 0 !important; }
          body, html, main, .fixed { background: white !important; }
          @page { margin: 15mm; size: A4 portrait; }
        }
      `}</style>
      <article className="document-paper bg-white text-gray-700 text-sm leading-relaxed p-6 sm:p-12">
        {doc.is_test && (
          <p className="border border-red-300 bg-red-50 text-red-700 text-xs font-semibold px-3 py-2 mb-6">
            TEST DOCUMENT: for trying out the portal only. Not a binding agreement.
          </p>
        )}
        <header className="border-b-2 border-[#fa5c1b] pb-5 mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#c2410c]">
            Rogue Studio · {KIND_LABEL[doc.kind] ?? 'Document'}
          </p>
          <h1 className="text-2xl font-bold text-gray-900 mt-1 text-balance">{doc.title}</h1>
          <p className="text-xs text-gray-500 mt-1">
            Prepared for {clientName} · Version {doc.version}
          </p>
        </header>

        {renderBody(doc.body)}

        {doc.requires_signature && (
          <section className="grid sm:grid-cols-2 print:grid-cols-2 gap-4 mt-8 break-inside-avoid">
            <SignatureBlock heading="For the client" signature={clientSignature} />
            <SignatureBlock heading="For Rogue Studio" signature={signatures.find((s) => s.party === 'provider')} />
          </section>
        )}

        {clientSignature && (
          <section className="mt-10 pt-6 border-t border-gray-200 break-inside-avoid">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Signing certificate</h2>
            <dl className="grid grid-cols-[8rem_1fr] sm:grid-cols-[11rem_1fr] gap-x-4 gap-y-2 text-xs">
              {[
                ['Signed by', clientSignature.signer_name],
                ['Portal account', clientSignature.signer_email],
                ['Signed at', formatDateTime(clientSignature.signed_at)],
                ['First opened', formatDateTime(doc.viewed_at)],
                ['IP address', clientSignature.ip_address ?? 'Not recorded'],
                ['Device', clientSignature.user_agent ?? 'Not recorded'],
                ['Agreed to', clientSignature.consent_text],
                ['Document ID', doc.id],
                ['Text fingerprint', `SHA-256 ${clientSignature.content_hash}`],
                ['Text check', hashMatches ? 'Matches the text that was signed' : 'DOES NOT MATCH the text that was signed'],
              ].map(([label, value]) => (
                <Fragment key={label}>
                  <dt className="text-gray-500">{label}</dt>
                  <dd className={`text-gray-900 [overflow-wrap:anywhere] ${label === 'Text check' && !hashMatches ? 'text-red-700 font-bold' : ''}`}>{value}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
        )}
      </article>
    </>
  )
}
