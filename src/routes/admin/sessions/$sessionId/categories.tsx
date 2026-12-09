import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { CategoriesTab } from '@/components/admin/categories-tab'

const sessionRoute = getRouteApi('/admin/sessions/$sessionId')

export const Route = createFileRoute('/admin/sessions/$sessionId/categories')({
  head: () => ({ meta: [{ title: 'Session categories · Admin · EAL EDC FAREWELL' }] }),
  component: SessionCategoriesPage,
})

function SessionCategoriesPage() {
  const data = sessionRoute.useLoaderData()
  if (!data) return null
  return <CategoriesTab key={data.session.id} data={data} />
}
