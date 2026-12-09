import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Progress } from '@/components/ui/progress'
import type { NominationDivision, NominationFormData, NominationPerson } from '@/lib/app-types'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'
import { getErrorMessage } from '@/lib/format'
import { cn } from '@/lib/utils'
import { submitNominations } from '@/server/functions/event'
import { CategoryStep, type SelectedNominee } from './category-step'
import { ReviewStep } from './review-step'
import { matchesQuery } from './search-filter'
import { StepNavigator } from './step-navigator'
import { useTypeformKeys } from './use-typeform-keys'

/**
 * Typeform-style ballot: one category per screen (division → person), then a
 * review step with a one-time submit.
 */
export function NominationWizard({ form }: { form: NominationFormData }) {
  const router = useRouter()
  const submit = useServerFn(submitNominations)
  const { categories, divisions, voterDivision } = form
  const reviewIndex = categories.length
  const totalSteps = categories.length + 1

  const nomineeById = useMemo(() => {
    const map = new Map<string, SelectedNominee>()
    for (const division of divisions) {
      for (const person of division.people) map.set(person.id, { person, division })
    }
    return map
  }, [divisions])
  const divisionById = useMemo(() => new Map(divisions.map((division) => [division.id, division])), [divisions])

  const [stepIndex, setStepIndex] = useState(0)
  const [direction, setDirection] = useState<1 | -1>(1)
  // categoryId -> personId
  const [selections, setSelections] = useState<Record<string, string>>({})
  // categoryId -> division being browsed (Stage B), or null for Stage A
  const [browsing, setBrowsing] = useState<Record<string, string | null>>({})
  const [query, setQuery] = useState('')
  const [returnToReview, setReturnToReview] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const getSelection = useCallback(
    (categoryId: string): SelectedNominee | null => {
      const personId = selections[categoryId]
      return personId ? (nomineeById.get(personId) ?? null) : null
    },
    [selections, nomineeById],
  )

  const category = stepIndex < reviewIndex ? categories[stepIndex] : null
  const browsingDivision = category ? (divisionById.get(browsing[category.id] ?? '') ?? null) : null
  const selected = category ? getSelection(category.id) : null
  const answeredCount = categories.filter((item) => selections[item.id]).length
  const isComplete = answeredCount === categories.length

  const visibleDivisions = useMemo(
    () => divisions.filter((division) => matchesQuery(query, division.name, division.description)),
    [divisions, query],
  )
  const visiblePeople = useMemo(
    () =>
      browsingDivision
        ? browsingDivision.people.filter((person) => matchesQuery(query, person.name, person.roleTitle))
        : [],
    [browsingDivision, query],
  )

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goTo(index: number) {
    const next = Math.max(0, Math.min(reviewIndex, index))
    if (next === stepIndex) return
    setDirection(next > stepIndex ? 1 : -1)
    setStepIndex(next)
    setQuery('')
    if (next === reviewIndex) setReturnToReview(false)
    scrollToTop()
  }

  function goNext() {
    if (returnToReview) {
      setReturnToReview(false)
      goTo(reviewIndex)
      return
    }
    goTo(stepIndex + 1)
  }

  function pickDivision(division: NominationDivision) {
    if (!category || division.people.length === 0) return
    setDirection(1)
    setBrowsing((previous) => ({ ...previous, [category.id]: division.id }))
    setQuery('')
    scrollToTop()
  }

  function changeDivision() {
    if (!category) return
    setDirection(-1)
    setBrowsing((previous) => ({ ...previous, [category.id]: null }))
    setQuery('')
  }

  function pickPerson(person: NominationPerson) {
    if (!category) return
    // Single choice: a new pick always replaces the previous one.
    setSelections((previous) => ({ ...previous, [category.id]: person.id }))
  }

  function confirmStep() {
    if (!category || !selections[category.id]) return
    goNext()
  }

  function editCategory(index: number) {
    setReturnToReview(true)
    goTo(index)
  }

  async function handleSubmit() {
    if (!isComplete || submitting) return
    setSubmitting(true)
    try {
      await submit({
        data: {
          selections: categories.map((item) => ({ categoryId: item.id, personId: selections[item.id] })),
        },
      })
      toast.success('Nominations submitted. Thank you for voting!')
      // Reloads the route, which now renders the locked receipt.
      invalidateBootstrapCache()
      await router.invalidate()
    } catch (error) {
      toast.error(getErrorMessage(error))
      setSubmitting(false)
      setConfirmOpen(false)
    }
  }

  useTypeformKeys(
    {
      onLetter: (index) => {
        if (!category) return
        if (browsingDivision) {
          const person = visiblePeople[index]
          if (person) pickPerson(person)
        } else {
          const division = visibleDivisions[index]
          if (division) pickDivision(division)
        }
      },
      onEnter: () => {
        if (category) confirmStep()
        else if (isComplete) setConfirmOpen(true)
      },
      onBack: () => {
        if (browsingDivision) changeDivision()
      },
      onPrev: () => goTo(stepIndex - 1),
      onNext: () => goTo(stepIndex + 1),
    },
    !submitting && !confirmOpen,
  )

  const progressValue = ((stepIndex + 1) / totalSteps) * 100
  const stepKey = `${stepIndex}:${browsingDivision?.id ?? 'divisions'}`

  return (
    <div className="relative">
      <div className="sticky top-14 z-30">
        <Progress
          value={progressValue}
          aria-label={`Question ${stepIndex + 1} of ${totalSteps}`}
          className="h-1 rounded-none bg-primary/15"
        />
      </div>

      <div className="flex min-h-[calc(100svh-3.75rem)] items-center pt-14 pb-28 sm:pt-20">
        <div
          key={stepKey}
          className={cn(
            'w-full animate-in duration-300 ease-out fade-in',
            direction === 1 ? 'slide-in-from-bottom-6' : 'slide-in-from-top-6',
          )}
        >
          {category ? (
            <CategoryStep
              number={stepIndex + 1}
              category={category}
              voterDivisionId={voterDivision.id}
              divisions={divisions}
              visibleDivisions={visibleDivisions}
              browsingDivision={browsingDivision}
              visiblePeople={visiblePeople}
              selected={selected}
              query={query}
              onQueryChange={setQuery}
              onPickDivision={pickDivision}
              onChangeDivision={changeDivision}
              onPickPerson={pickPerson}
              onConfirm={confirmStep}
            />
          ) : (
            <ReviewStep
              number={totalSteps}
              categories={categories}
              getSelection={getSelection}
              onEdit={editCategory}
              onSubmit={handleSubmit}
              confirmOpen={confirmOpen}
              onConfirmOpenChange={setConfirmOpen}
              submitting={submitting}
            />
          )}
        </div>
      </div>

      <StepNavigator
        current={stepIndex + 1}
        total={totalSteps}
        canGoPrev={stepIndex > 0 && !submitting}
        canGoNext={stepIndex < reviewIndex && !submitting}
        onPrev={() => goTo(stepIndex - 1)}
        onNext={() => goTo(stepIndex + 1)}
      />
    </div>
  )
}
