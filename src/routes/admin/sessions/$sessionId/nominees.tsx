import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { SessionNominees } from '@/components/admin/session-nominees'

const sessionRoute = getRouteApi('/admin/sessions/$sessionId')

export const Route = createFileRoute('/admin/sessions/$sessionId/nominees')({
  head: () => ({ meta: [{ title: 'Session nominees · Admin · EAL EDC FAREWELL' }] }),
  component: SessionNomineesPage,
})

function SessionNomineesPage() {
  const data = sessionRoute.useLoaderData()
  if (!data) return null
  return <SessionNominees key={data.session.id} data={data} />
}
