import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { ResultsTab } from '@/components/admin/results-tab'

const sessionRoute = getRouteApi('/admin/sessions/$sessionId')

export const Route = createFileRoute('/admin/sessions/$sessionId/results')({
  head: () => ({ meta: [{ title: 'Session results · Admin · EAL EDC FAREWELL' }] }),
  component: SessionResultsPage,
})

function SessionResultsPage() {
  const data = sessionRoute.useLoaderData()
  if (!data) return null
  return <ResultsTab key={data.session.id} data={data} />
}
