import Link from 'next/link'
import { getPortalClient } from '@/lib/portal'
import { formatDateTime, parsePlan, type ClientDocument } from '@/lib/documents'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My Plan — Client Portal' }

export default async function PortalPlanPage() {
  const { supabase, client } = await getPortalClient()
  const { data, error } = await supabase
    .from('client_documents')
    .select('id, title, version, status, plan, signed_at, sent_at')
    .eq('client_id', client.id)
    .eq('kind', 'contract')
    .in('status', ['sent', 'viewed', 'signed'])
    .neq('plan', '')
    .order('sent_at', { ascending: false })

  const docs = (data ?? []) as ClientDocument[]
  // The signed contract is the one in force; an unsigned one is only shown if nothing is signed.
  const doc = docs.find((d) => d.status === 'signed') ?? docs[0]

  return (
    <div className="p-6 md:p-8 max-w-[1000px]">
      <h1 className="text-2xl font-bold text-white mb-1">My Plan</h1>

      {error ? (
        <p className="text-sm text-red-400 mt-4">Your plan could not be loaded. Please try again later.</p>
      ) : !doc ? (
        <p className="bg-[#1c1b1b] rounded-2xl text-sm text-gray-500 p-8 text-center mt-6">
          Your plan will appear here once Rogue Studio sends your contract.
        </p>
      ) : (
        <>
          <p className="text-sm text-gray-400 mb-6">
            {doc.status === 'signed'
              ? `Based on the contract you signed on ${formatDateTime(doc.signed_at)}. `
              : 'Proposed plan. It starts once you sign the contract. '}
            <Link href={`/portal/documents/${doc.id}`} className="text-[#fa5c1b] hover:underline">
              {doc.status === 'signed' ? 'View contract' : 'Read and sign'}
            </Link>
          </p>
          <div className="grid md:grid-cols-2 gap-5 items-start">
            {parsePlan(doc.plan).map((section, i) => (
              <section key={i} className="bg-[#1c1b1b] rounded-2xl p-6">
                <h2 className="font-semibold text-white mb-4">{section.title}</h2>
                <dl className="space-y-3 text-sm">
                  {section.items.map((item, n) => (
                    <div key={n} className={item.label ? 'grid grid-cols-[2fr_3fr] gap-4' : ''}>
                      {item.label && <dt className="text-gray-500">{item.label}</dt>}
                      <dd className="text-gray-200">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-6">This is a summary. The contract itself has the full terms.</p>
        </>
      )}
    </div>
  )
}
