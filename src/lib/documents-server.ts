import 'server-only'
import { createHash } from 'node:crypto'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { ClientDocument } from '@/lib/documents'

/** Fingerprint of everything the client agrees to. Changing the format invalidates old hashes. */
export function hashDocument(doc: Pick<ClientDocument, 'title' | 'version' | 'body' | 'plan'>) {
  return createHash('sha256')
    .update(JSON.stringify([doc.title, doc.version, doc.body, doc.plan]), 'utf8')
    .digest('hex')
}

/** Must be called by every admin document page and action before using the service-role client. */
export async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/client-login')

  const { data } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .limit(1)
  if (data?.[0]?.role !== 'admin') redirect('/client-login')

  return user
}
