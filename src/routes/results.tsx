import { createFileRoute, redirect } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { NoSessionState } from '@/components/nomination/ballot-states'
import { ResultsBigScreenNotice } from '@/components/results/results-big-screen-notice'
import { ResultsLocked } from '@/components/results/results-locked'
import { ResultsNoResults } from '@/components/results/results-no-results'
import { ResultsShowcase } from '@/components/results/results-showcase'
import { isUuid } from '@/lib/session-access'
import { getPublicResults } from '@/server/functions/event'

interface ResultsSearch {
  /** Admins only: present a specific session (voters are pinned to the active one). */
  session?: string
  /** Admins only: open the big-screen presenter even before results unlock. */
  present?: boolean
}

export const Route = createFileRoute('/results')({
  validateSearch: (search: Record<string, unknown>): ResultsSearch => ({
    session: isUuid(search.session) ? search.session : undefined,
    present:
      search.present === true || search.present === 1 || search.present === '1' || search.present === 'true'
        ? true
        : undefined,
  }),
  beforeLoad: ({ context }) => {
    if (context.bootstrap.envStatus.isFullyConfigured && !context.bootstrap.user) {
      throw redirect({ to: '/sign-in' })
    }
  },
  loaderDeps: ({ search }) => ({ sessionId: search.session, present: search.present === true }),
  loader: async ({ context, deps }) => {
    if (!context.bootstrap.envStatus.isFullyConfigured || !context.bootstrap.user) {
      return null
    }
    return getPublicResults({ data: { sessionId: deps.sessionId, previewPresentation: deps.present } })
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title:
          loaderData && 'eventName' in loaderData
            ? `Results · ${loaderData.eventName}`
            : 'Results · EAL EDC FAREWELL',
      },
    ],
  }),
  pendingComponent: ResultsSkeleton,
  component: ResultsPage,
})

function ResultsPage() {
  const data = Route.useLoaderData()
  if (!data) return null

  switch (data.status) {
    case 'no_session':
      return <NoSessionState isAdmin={data.isAdmin} />
    case 'no_results':
      return (
        <ResultsNoResults
          sessionId={data.sessionId}
          eventName={data.eventName}
          eventSubtitle={data.eventSubtitle}
          totalSubmissions={data.totalSubmissions}
          totalCategories={data.totalCategories}
          isAdmin={data.isAdmin}
        />
      )
    case 'big_screen_only':
      return (
        <ResultsBigScreenNotice
          eventName={data.eventName}
          eventSubtitle={data.eventSubtitle}
          totalSubmissions={data.totalSubmissions}
          totalCategories={data.totalCategories}
        />
      )
    case 'locked':
      return (
        <ResultsLocked
          sessionId={data.sessionId}
          eventName={data.eventName}
          eventSubtitle={data.eventSubtitle}
          resultsRevealAt={data.resultsRevealAt}
          totalSubmissions={data.totalSubmissions}
          totalCategories={data.totalCategories}
          isAdmin={data.isAdmin}
        />
      )
    case 'open':
      return (
        <ResultsShowcase
          // Remount per session and mode so reveal state never leaks between them.
          key={`${data.sessionId}:${data.presentationMode}`}
          sessionId={data.sessionId}
          eventName={data.eventName}
          results={data.results}
          isAdmin={data.isAdmin}
          presentationMode={data.presentationMode}
        />
      )
  }
}

function ResultsSkeleton() {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] w-full max-w-4xl flex-col justify-center gap-4 px-8 py-16">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-6 w-1/2" />
      <div className="mt-10 flex flex-col items-center gap-4">
        <Skeleton className="size-28 rounded-full" />
        <Skeleton className="h-14 w-80 max-w-full rounded-full" />
      </div>
    </div>
  )
}
