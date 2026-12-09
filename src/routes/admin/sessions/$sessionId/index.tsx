import { createFileRoute, getRouteApi } from '@tanstack/react-router'
import { OverviewTab } from '@/components/admin/overview-tab'
import { SessionKpis } from '@/components/admin/session-kpis'

const sessionRoute = getRouteApi('/admin/sessions/$sessionId')

export const Route = createFileRoute('/admin/sessions/$sessionId/')({
  component: SessionOverviewPage,
})

function SessionOverviewPage() {
  const data = sessionRoute.useLoaderData()
  if (!data) return null
  return (
    <>
      <SessionKpis data={data} />
      <OverviewTab key={data.session.id} data={data} />
    </>
  )
}
