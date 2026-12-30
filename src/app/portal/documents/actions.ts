'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getPortalClient } from '@/lib/portal'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashDocument } from '@/lib/documents-server'
import { CONSENT_TEXT, isAwaitingSignature, type ClientDocument } from '@/lib/documents'

const MAX_SIGNATURE_LENGTH = 400_000

/** Loads a document through the client's own session, so RLS decides access. */
async function loadOwnDocument(id: string) {
  const { supabase, user, client } = await getPortalClient()
  const { data } = await supabase
    .from('client_documents')
    .select('*')
    .eq('id', id)
    .eq('client_id', client.id)
    .neq('status', 'draft')
    .maybeSingle()
  return { user, client, doc: data as ClientDocument | null }
}

export async function markViewed(id: string) {
  const { doc } = await loadOwnDocument(String(id))
  if (doc?.status !== 'sent') return
  await createAdminClient()
    .from('client_documents')
    .update({ status: 'viewed', viewed_at: new Date().toISOString() })
    .eq('id', doc.id)
    .eq('status', 'sent')
}

export async function signDocument(input: {
  id: string
  name: string
  signature: string
  agreed: boolean
  hash: string
}): Promise<{ error?: string }> {
  const name = String(input.name ?? '').trim()
  const signature = String(input.signature ?? '')

  if (input.agreed !== true) return { error: 'Please tick the box to agree.' }
  if (name.length < 2 || name.length > 120) return { error: 'Please type your full name.' }
  if (
    signature.length > MAX_SIGNATURE_LENGTH ||
    !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(signature)
  ) {
    return { error: 'Please draw your signature again.' }
  }

  const { user, client, doc } = await loadOwnDocument(String(input.id))
  if (!doc) return { error: 'Document not found.' }
  if (!isAwaitingSignature(doc)) return { error: 'This document is no longer open for signing. Refresh the page.' }
  if (input.hash !== doc.content_hash || hashDocument(doc) !== doc.content_hash) {
    return { error: 'This document has changed. Refresh the page and read it again.' }
  }

  const h = await headers()
  const { error } = await createAdminClient().rpc('sign_client_document', {
    p_document_id: doc.id,
    p_client_id: client.id,
    p_user_id: user.id,
    p_name: name,
    p_email: user.email,
    p_signature: signature,
    p_consent: CONSENT_TEXT,
    p_hash: doc.content_hash,
    p_ip: h.get('x-forwarded-for')?.split(',')[0].trim() ?? null,
    p_user_agent: h.get('user-agent')?.slice(0, 500) ?? null,
  })
  if (error) {
    console.error('sign_client_document failed:', error.message)
    return { error: 'Your signature could not be saved. Please try again.' }
  }

  revalidatePath('/portal', 'layout')
  return {}
}
