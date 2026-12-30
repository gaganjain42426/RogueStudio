/** Types and helpers shared by the portal and admin document pages. */

export type DocStatus = 'draft' | 'sent' | 'viewed' | 'signed' | 'declined' | 'void'

export type ClientDocument = {
  id: string
  client_id: string
  kind: string
  title: string
  version: number
  status: DocStatus
  requires_signature: boolean
  is_test: boolean
  body: string
  plan: string
  content_hash: string | null
  sent_at: string | null
  viewed_at: string | null
  signed_at: string | null
  created_at: string
}

export type DocumentSignature = {
  id: string
  party: 'client' | 'provider'
  signer_name: string
  signer_email: string
  signature_image: string
  consent_text: string
  content_hash: string
  ip_address: string | null
  user_agent: string | null
  signed_at: string
}

export const KIND_LABEL: Record<string, string> = {
  proposal: 'Proposal',
  contract: 'Contract',
  scope: 'Scope of work',
  onboarding: 'Onboarding guide',
  other: 'Document',
}

export const STATUS_STYLE: Record<DocStatus, string> = {
  draft: 'bg-gray-500/20 text-gray-400',
  sent: 'bg-blue-500/20 text-blue-400',
  viewed: 'bg-orange-500/20 text-orange-400',
  signed: 'bg-green-500/20 text-green-400',
  declined: 'bg-red-500/20 text-red-400',
  void: 'bg-gray-500/20 text-gray-500',
}

export const CONSENT_TEXT =
  'I have read this document, I agree to its terms, and I am authorised to sign it. I agree that my electronic signature has the same intent as signing by hand.'

export function isAwaitingSignature(doc: Pick<ClientDocument, 'status' | 'requires_signature'>) {
  return doc.requires_signature && (doc.status === 'sent' || doc.status === 'viewed')
}

/** Status wording for the client; admins see the raw status. */
export function clientStatusLabel(doc: Pick<ClientDocument, 'status' | 'requires_signature'>) {
  if (isAwaitingSignature(doc)) return 'Waiting for your signature'
  if (doc.status === 'signed') return 'Signed'
  if (doc.status === 'declined') return 'Declined'
  if (doc.status === 'void') return 'Cancelled'
  return 'For your reference'
}

export function formatDateTime(iso: string | null) {
  if (!iso) return '—'
  return (
    new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' IST'
  )
}

export type PlanSection = { title: string; items: { label: string; value: string }[] }

/**
 * Parses the plan summary: "# Section" headings followed by "Label: value" lines.
 */
export function parsePlan(text: string): PlanSection[] {
  const sections: PlanSection[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('# ')) {
      sections.push({ title: line.slice(2), items: [] })
      continue
    }
    if (sections.length === 0) sections.push({ title: 'Details', items: [] })
    const colon = line.indexOf(':')
    sections[sections.length - 1].items.push(
      colon === -1
        ? { label: '', value: line }
        : { label: line.slice(0, colon).trim(), value: line.slice(colon + 1).trim() }
    )
  }
  return sections
}
