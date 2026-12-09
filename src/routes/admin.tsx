import { createFileRoute, redirect } from '@tanstack/react-router'
import { AccessDenied, AdminShell, AdminSkeleton } from '@/components/admin/admin-shell'
import { getAdminShellData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin')({
  beforeLoad: ({ context }) => {
    if (context.bootstrap.envStatus.isFullyConfigured && !context.bootstrap.user) {
      throw redirect({ to: '/sign-in' })
    }
  },
  loader: async ({ context }) => {
    // Non-admins never call the admin server functions; they see Access Denied.
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) {
      return null
    }
    return getAdminShellData()
  },
  head: () => ({ meta: [{ title: 'Admin · EAL EDC FAREWELL' }] }),
  pendingComponent: AdminSkeleton,
  component: AdminLayout,
})

function AdminLayout() {
  const data = Route.useLoaderData()
  const { bootstrap } = Route.useRouteContext()

  if (!bootstrap.envStatus.isFullyConfigured) return null
  if (!bootstrap.isAdmin || !data) return <AccessDenied />

  return <AdminShell data={data} />
}
