'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { hashDocument, requireAdmin } from '@/lib/documents-server'
import type { ClientDocument } from '@/lib/documents'

const field = (form: FormData, name: string) =>
  String(form.get(name) ?? '').replace(/\r\n/g, '\n').trim()

function detailUrl(id: string, error?: string) {
  return `/admin/documents/${id}${error ? `?error=${encodeURIComponent(error)}` : ''}`
}

async function load(id: string) {
  const db = createAdminClient()
  const { data } = await db.from('client_documents').select('*').eq('id', id).maybeSingle()
  if (!data) redirect('/admin/documents')
  return { db, doc: data as ClientDocument }
}

/** Creates a draft: blank, copied for any client, or as the next version of a document. */
export async function createDocument(form: FormData) {
  await requireAdmin()
  const db = createAdminClient()
  const sourceId = field(form, 'source')
  const asNewVersion = field(form, 'newVersion') === '1'

  let source: ClientDocument | null = null
  if (sourceId) source = (await load(sourceId)).doc

  const clientId = asNewVersion && source ? source.client_id : field(form, 'client_id')
  const title = (asNewVersion && source ? source.title : field(form, 'title')) || source?.title
  if (!clientId || !title) redirect('/admin/documents?error=Choose+a+client+and+enter+a+title')

  const { data, error } = await db
    .from('client_documents')
    .insert({
      client_id: clientId,
      title,
      kind: source?.kind ?? (field(form, 'kind') || 'contract'),
      version: asNewVersion && source ? source.version + 1 : 1,
      body: source?.body ?? '',
      plan: source?.plan ?? '',
      requires_signature: source?.requires_signature ?? true,
      is_test: asNewVersion && source ? source.is_test : false,
    })
    .select('id')
    .single()
  if (error) redirect(`/admin/documents?error=${encodeURIComponent(error.message)}`)
  redirect(detailUrl(data.id))
}

/** Saves a draft; the "send" button also locks the text and shows it to the client. */
export async function saveDocument(form: FormData) {
  await requireAdmin()
  const id = field(form, 'id')
  const { db, doc } = await load(id)
  if (doc.status !== 'draft') redirect(detailUrl(id, 'This document is locked.'))

  const next = {
    title: field(form, 'title'),
    kind: field(form, 'kind'),
    body: field(form, 'body'),
    plan: field(form, 'plan'),
    requires_signature: form.get('requires_signature') === 'on',
    is_test: form.get('is_test') === 'on',
  }
  if (!next.title) redirect(detailUrl(id, 'Enter a title.'))

  const send = form.get('intent') === 'send'
  if (send && !next.body) redirect(detailUrl(id, 'Add the document text before sending.'))

  const { error } = await db
    .from('client_documents')
    .update(
      send
        ? {
            ...next,
            status: 'sent',
            sent_at: new Date().toISOString(),
            content_hash: hashDocument({ ...next, version: doc.version }),
          }
        : next
    )
    .eq('id', id)
    .eq('status', 'draft')
  if (error) redirect(detailUrl(id, error.message))
  revalidatePath('/admin/documents', 'layout')
  redirect(detailUrl(id))
}

export async function voidDocument(form: FormData) {
  await requireAdmin()
  const id = field(form, 'id')
  const { error } = await createAdminClient()
    .from('client_documents')
    .update({ status: 'void' })
    .eq('id', id)
    .in('status', ['sent', 'viewed'])
  if (error) redirect(detailUrl(id, error.message))
  revalidatePath('/admin/documents', 'layout')
  redirect(detailUrl(id))
}

export async function deleteDraft(form: FormData) {
  await requireAdmin()
  await createAdminClient()
    .from('client_documents')
    .delete()
    .eq('id', field(form, 'id'))
    .eq('status', 'draft')
  redirect('/admin/documents')
}
