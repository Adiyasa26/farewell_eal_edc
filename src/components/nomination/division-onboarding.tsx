import { Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Building2Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import type { OnboardingDivision } from '@/lib/app-types'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'
import { getErrorMessage, optionLetter, pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { selectMyDivision } from '@/server/functions/event'
import { ChoiceList, ChoiceOption } from './choice-option'
import { ConfirmBar, QuestionLayout } from './question-layout'
import { SearchFilter, matchesQuery } from './search-filter'
import { useTypeformKeys } from './use-typeform-keys'

const SEARCH_THRESHOLD = 6

/** First-time step: the voter picks their own (home) division. */
export function DivisionOnboarding({
  divisions,
  firstName,
  isAdmin,
}: {
  divisions: OnboardingDivision[]
  firstName: string | null
  isAdmin: boolean
}) {
  const router = useRouter()
  const selectDivision = useServerFn(selectMyDivision)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [pending, setPending] = useState(false)

  const visible = useMemo(
    () => divisions.filter((division) => matchesQuery(query, division.name, division.description)),
    [divisions, query],
  )

  async function confirm() {
    if (!selectedId || pending) return
    setPending(true)
    try {
      const profile = await selectDivision({ data: { divisionId: selectedId } })
      toast.success(`Welcome to the ballot, ${profile.divisionName}!`)
      invalidateBootstrapCache()
      await router.invalidate()
    } catch (error) {
      toast.error(getErrorMessage(error))
      setPending(false)
    }
  }

  useTypeformKeys(
    {
      onLetter: (index) => {
        const division = visible[index]
        if (division) setSelectedId(division.id)
      },
      onEnter: confirm,
    },
    !pending,
  )

  if (divisions.length === 0) {
    return (
      <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2Icon />
            </EmptyMedia>
            <EmptyTitle>No divisions yet</EmptyTitle>
            <EmptyDescription>
              The organizers have not added any divisions. Check back once the ballot is ready.
            </EmptyDescription>
          </EmptyHeader>
          {isAdmin && (
            <EmptyContent>
              <Button asChild>
                <Link to="/admin/nominees">Add divisions in Admin</Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center py-16">
      <QuestionLayout
        className="animate-in duration-500 fade-in slide-in-from-bottom-4"
        number={1}
        title={
          <>
            Welcome{firstName ? `, ${firstName}` : ''}! Which <strong className="font-semibold">division</strong> are
            you in?
          </>
        }
        emoji="👋"
        description="We use your home division to count cross-division votes, which break ties. It is locked once you submit."
        helper="Choose one"
        footer={<ConfirmBar disabled={!selectedId} pending={pending} onConfirm={confirm} />}
      >
        {divisions.length > SEARCH_THRESHOLD && (
          <SearchFilter
            value={query}
            onChange={setQuery}
            placeholder="Search divisions"
            resultCount={visible.length}
            onPickSingle={() => {
              const only = visible[0]
              if (only) setSelectedId(only.id)
            }}
          />
        )}
        <div className={cn('transition-opacity', pending && 'pointer-events-none opacity-60')}>
          <ChoiceList label="Your division">
            {visible.map((division, index) => (
              <ChoiceOption
                key={division.id}
                letter={optionLetter(index)}
                label={division.name}
                description={division.description || pluralize(division.peopleCount, 'person', 'people')}
                selected={selectedId === division.id}
                onSelect={() => setSelectedId(division.id)}
              />
            ))}
            {visible.length === 0 && (
              <p className="py-2 text-sm text-muted-foreground">No divisions match “{query}”.</p>
            )}
          </ChoiceList>
        </div>
      </QuestionLayout>
    </div>
  )
}
