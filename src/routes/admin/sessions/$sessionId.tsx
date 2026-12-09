import { createFileRoute } from '@tanstack/react-router'
import { AdminPageSkeleton } from '@/components/admin/admin-shell'
import { SessionNotFound, SessionWorkspace } from '@/components/admin/session-workspace'
import { getAdminSessionData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin/sessions/$sessionId')({
  loader: async ({ context, params }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) return null
    return getAdminSessionData({ data: { sessionId: params.sessionId } })
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.session.name ?? 'Session'} · Admin · EAL EDC FAREWELL` }],
  }),
  pendingComponent: AdminPageSkeleton,
  component: SessionWorkspacePage,
})

function SessionWorkspacePage() {
  const data = Route.useLoaderData()
  const { bootstrap } = Route.useRouteContext()
  if (!bootstrap.isAdmin) return null
  if (!data) return <SessionNotFound />
  return <SessionWorkspace data={data} />
}
