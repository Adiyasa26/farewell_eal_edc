import { createFileRoute, redirect } from '@tanstack/react-router'
import { AdminPageSkeleton } from '@/components/admin/admin-shell'
import { SessionsHub } from '@/components/admin/sessions-hub'
import { isUuid } from '@/lib/session-access'
import { getAdminSessionsHubData } from '@/server/functions/admin'

interface AdminHubSearch {
  /** Legacy `/admin?session=<id>` links redirect to that session's workspace. */
  session?: string
}

export const Route = createFileRoute('/admin/')({
  validateSearch: (search: Record<string, unknown>): AdminHubSearch => ({
    session: isUuid(search.session) ? search.session : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.session && isUuid(search.session)) {
      throw redirect({ to: '/admin/sessions/$sessionId', params: { sessionId: search.session } })
    }
  },
  loader: async ({ context }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) return null
    return getAdminSessionsHubData()
  },
  head: () => ({ meta: [{ title: 'Sessions · Admin · EAL EDC FAREWELL' }] }),
  pendingComponent: AdminPageSkeleton,
  component: SessionsHubPage,
})

function SessionsHubPage() {
  const data = Route.useLoaderData()
  if (!data) return null
  return <SessionsHub data={data} />
}
