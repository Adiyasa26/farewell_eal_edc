import { createFileRoute, redirect } from '@tanstack/react-router'
import {
  BallotSkeleton,
  NoCategoriesState,
  NoSessionState,
  VotingClosedState,
} from '@/components/nomination/ballot-states'
import { DivisionOnboarding } from '@/components/nomination/division-onboarding'
import { NominationWizard } from '@/components/nomination/nomination-wizard'
import { SubmissionReceipt } from '@/components/nomination/submission-receipt'
import { getNominationFormData, getOnboardingDivisions } from '@/server/functions/event'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.bootstrap.envStatus.isFullyConfigured && !context.bootstrap.user) {
      throw redirect({ to: '/sign-in' })
    }
  },
  loader: async ({ context }) => {
    const { bootstrap } = context
    if (!bootstrap.envStatus.isFullyConfigured || !bootstrap.user) {
      return { kind: 'unavailable' as const }
    }
    if (!bootstrap.activeSession) {
      return { kind: 'no_session' as const }
    }
    if (!bootstrap.voterProfile) {
      return { kind: 'onboarding' as const, divisions: await getOnboardingDivisions() }
    }
    return { kind: 'ballot' as const, form: await getNominationFormData() }
  },
  head: ({ match }) => ({
    meta: [{ title: match.context.bootstrap.activeSession?.name ?? 'EAL EDC FAREWELL' }],
  }),
  pendingComponent: BallotSkeleton,
  component: HomePage,
})

function HomePage() {
  const data = Route.useLoaderData()
  const { bootstrap } = Route.useRouteContext()

  // The root route renders the setup checklist in this case.
  if (data.kind === 'unavailable') return null

  if (data.kind === 'no_session') return <NoSessionState isAdmin={bootstrap.isAdmin} />

  if (data.kind === 'onboarding') {
    const displayName = bootstrap.user?.displayName ?? ''
    const firstName = displayName && !displayName.includes('@') ? (displayName.split(/\s+/)[0] ?? null) : null
    return <DivisionOnboarding divisions={data.divisions} firstName={firstName} isAdmin={bootstrap.isAdmin} />
  }

  const { form } = data
  const hasResults = bootstrap.activeSession?.hasResults === true

  if (form.hasSubmitted) {
    return (
      <SubmissionReceipt
        eventName={form.eventName}
        submittedAt={form.submittedAt}
        nominations={form.submittedNominations}
        voterDivisionName={form.voterDivision.name}
        isResultsOpen={bootstrap.activeSession?.isResultsOpen === true}
        hasResults={hasResults}
      />
    )
  }

  if (!form.votingOpen) return <VotingClosedState isAdmin={bootstrap.isAdmin} hasResults={hasResults} />
  if (form.categories.length === 0) return <NoCategoriesState isAdmin={bootstrap.isAdmin} />

  return <NominationWizard form={form} />
}
