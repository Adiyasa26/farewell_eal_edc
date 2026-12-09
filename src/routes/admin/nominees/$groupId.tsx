import { createFileRoute } from '@tanstack/react-router'
import { AdminPageSkeleton } from '@/components/admin/admin-shell'
import { NomineeGroupWorkspace, NomineeGroupNotFound } from '@/components/admin/nominee-group-workspace'
import { getAdminNomineeGroupData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin/nominees/$groupId')({
  loader: async ({ context, params }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) return null
    return getAdminNomineeGroupData({ data: { groupId: params.groupId } })
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.group.name ?? 'Nominee group'} · Admin · EAL EDC FAREWELL` }],
  }),
  pendingComponent: AdminPageSkeleton,
  component: NomineeGroupPage,
})

function NomineeGroupPage() {
  const data = Route.useLoaderData()
  const { bootstrap } = Route.useRouteContext()
  if (!bootstrap.isAdmin) return null
  if (!data) return <NomineeGroupNotFound />
  return <NomineeGroupWorkspace key={data.group.id} data={data} />
}
