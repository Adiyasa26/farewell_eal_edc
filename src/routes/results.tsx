import { createFileRoute, redirect } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { ResultsLocked } from '@/components/results/results-locked'
import { ResultsShowcase } from '@/components/results/results-showcase'
import { getPublicResults } from '@/server/functions/event'

export const Route = createFileRoute('/results')({
  beforeLoad: ({ context }) => {
    if (context.bootstrap.envStatus.isFullyConfigured && !context.bootstrap.user) {
      throw redirect({ to: '/sign-in' })
    }
  },
  loader: async ({ context }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.user) {
      return null
    }
    return getPublicResults()
  },
  head: () => ({ meta: [{ title: 'Results · Company Farewell Awards' }] }),
  pendingComponent: ResultsSkeleton,
  component: ResultsPage,
})

function ResultsPage() {
  const data = Route.useLoaderData()
  if (!data) return null

  if (!data.isOpen) {
    return (
      <ResultsLocked
        eventName={data.eventName}
        eventSubtitle={data.eventSubtitle}
        resultsRevealAt={data.resultsRevealAt}
        totalSubmissions={data.totalSubmissions}
        totalCategories={data.totalCategories}
        isAdmin={data.isAdmin}
      />
    )
  }

  return (
    <ResultsShowcase
      eventName={data.eventName}
      eventSubtitle={data.eventSubtitle}
      totalSubmissions={data.totalSubmissions}
      results={data.results}
    />
  )
}

function ResultsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 py-16">
      <Skeleton className="h-6 w-32 rounded-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
      <div className="mt-6 grid w-full gap-6 md:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-64 w-full rounded-xl" />
        ))}
      </div>
    </div>
  )
}
