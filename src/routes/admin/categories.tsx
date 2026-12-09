import { createFileRoute } from '@tanstack/react-router'
import { AdminPageSkeleton } from '@/components/admin/admin-shell'
import { CategoriesLibrary } from '@/components/admin/categories-library'
import { getAdminCategoriesLibraryData } from '@/server/functions/admin'

export const Route = createFileRoute('/admin/categories')({
  loader: async ({ context }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.isAdmin) return null
    return getAdminCategoriesLibraryData()
  },
  head: () => ({ meta: [{ title: 'Categories · Admin · EAL EDC FAREWELL' }] }),
  pendingComponent: AdminPageSkeleton,
  component: CategoriesLibraryPage,
})

function CategoriesLibraryPage() {
  const data = Route.useLoaderData()
  if (!data) return null
  return <CategoriesLibrary data={data} />
}
