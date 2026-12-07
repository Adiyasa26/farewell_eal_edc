import { createFileRoute, redirect } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { AccessDenied, AdminDashboard } from '@/components/admin/admin-dashboard'
import { getAdminDashboardData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin')({
  beforeLoad: ({ context }) => {
    if (context.bootstrap.envStatus.isFullyConfigured && !context.bootstrap.user) {
      throw redirect({ to: '/sign-in' })
    }
  },
  loader: async ({ context }) => {
    // Non-admins never call the admin server function; they see Access Denied.
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) {
      return null
    }
    return getAdminDashboardData()
  },
  head: () => ({ meta: [{ title: 'Admin · Company Farewell Awards' }] }),
  pendingComponent: AdminSkeleton,
  component: AdminPage,
})

function AdminPage() {
  const data = Route.useLoaderData()
  const { bootstrap } = Route.useRouteContext()

  if (!bootstrap.envStatus.isFullyConfigured) return null
  if (!bootstrap.isAdmin || !data) return <AccessDenied />

  return <AdminDashboard data={data} />
}

function AdminSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6">
      <Skeleton className="h-9 w-40" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-9 w-full max-w-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  )
}
