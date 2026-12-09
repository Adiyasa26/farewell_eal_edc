import { createFileRoute } from '@tanstack/react-router'
import { AdminPageSkeleton } from '@/components/admin/admin-shell'
import { NomineesHub } from '@/components/admin/nominees-hub'
import { getAdminNomineeGroupsData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin/nominees/')({
  loader: async ({ context }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) return null
    return getAdminNomineeGroupsData()
  },
  head: () => ({ meta: [{ title: 'Nominees · Admin · EAL EDC FAREWELL' }] }),
  pendingComponent: AdminPageSkeleton,
  component: NomineesHubPage,
})

function NomineesHubPage() {
  const data = Route.useLoaderData()
  if (!data) return null
  return <NomineesHub data={data} />
}
