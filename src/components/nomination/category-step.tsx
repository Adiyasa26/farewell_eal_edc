import { ArrowLeftIcon, Building2Icon, UsersIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PersonAvatar } from '@/components/person-avatar'
import type { NominationCategory, NominationDivision, NominationPerson } from '@/lib/app-types'
import { optionLetter, pluralize } from '@/lib/format'
import { ChoiceList, ChoiceOption } from './choice-option'
import { ConfirmBar, QuestionLayout } from './question-layout'
import { SearchFilter } from './search-filter'

export const DIVISION_SEARCH_THRESHOLD = 6
export const PEOPLE_SEARCH_THRESHOLD = 8

export interface SelectedNominee {
  person: NominationPerson
  division: NominationDivision
}

/**
 * One award category, picked in two stages:
 * A) the nominee's division, then B) one person in that division.
 */
export function CategoryStep({
  number,
  category,
  voterDivisionId,
  divisions,
  visibleDivisions,
  browsingDivision,
  visiblePeople,
  selected,
  query,
  onQueryChange,
  onPickDivision,
  onChangeDivision,
  onPickPerson,
  onConfirm,
}: {
  number: number
  category: NominationCategory
  voterDivisionId: string
  divisions: NominationDivision[]
  visibleDivisions: NominationDivision[]
  browsingDivision: NominationDivision | null
  visiblePeople: NominationPerson[]
  selected: SelectedNominee | null
  query: string
  onQueryChange: (value: string) => void
  onPickDivision: (division: NominationDivision) => void
  onChangeDivision: () => void
  onPickPerson: (person: NominationPerson) => void
  onConfirm: () => void
}) {
  const stage = browsingDivision ? 'person' : 'division'

  return (
    <QuestionLayout
      number={number}
      title={category.title}
      emoji={category.emoji}
      description={category.description}
      helper={
        stage === 'division'
          ? 'First, pick the division your nominee works in'
          : 'Choose one person'
      }
      footer={<ConfirmBar disabled={!selected} onConfirm={onConfirm} />}
    >
      {selected && selected.division.id !== browsingDivision?.id && (
        <p className="text-sm text-muted-foreground">
          Current pick: <span className="font-medium text-foreground">{selected.person.name}</span> ·{' '}
          {selected.division.name}
        </p>
      )}

      {stage === 'division' ? (
        <>
          {divisions.length > DIVISION_SEARCH_THRESHOLD && (
            <SearchFilter
              value={query}
              onChange={onQueryChange}
              placeholder="Search divisions"
              resultCount={visibleDivisions.length}
              onPickSingle={() => {
                const only = visibleDivisions[0]
                if (only && only.people.length > 0) onPickDivision(only)
              }}
            />
          )}
          <ChoiceList label="Nominee's division">
            {visibleDivisions.map((division, index) => {
              const isEmpty = division.people.length === 0
              return (
                <ChoiceOption
                  key={division.id}
                  letter={optionLetter(index)}
                  label={division.name}
                  description={isEmpty ? 'No people listed yet' : pluralize(division.people.length, 'person', 'people')}
                  disabled={isEmpty}
                  selected={selected?.division.id === division.id}
                  trailing={
                    division.id === voterDivisionId ? (
                      <Badge variant="outline" className="hidden sm:inline-flex">
                        Your division
                      </Badge>
                    ) : undefined
                  }
                  onSelect={() => onPickDivision(division)}
                />
              )
            })}
            {visibleDivisions.length === 0 && (
              <p className="py-2 text-sm text-muted-foreground">No divisions match “{query}”.</p>
            )}
          </ChoiceList>
        </>
      ) : (
        browsingDivision && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 text-sm">
                <Building2Icon />
                {browsingDivision.name}
                <span className="text-muted-foreground">·</span>
                <UsersIcon />
                {browsingDivision.people.length}
              </Badge>
              <Button variant="ghost" size="sm" onClick={onChangeDivision}>
                <ArrowLeftIcon data-icon="inline-start" />
                Change division
              </Button>
            </div>
            {browsingDivision.people.length > PEOPLE_SEARCH_THRESHOLD && (
              <SearchFilter
                value={query}
                onChange={onQueryChange}
                placeholder={`Search ${browsingDivision.name}`}
                resultCount={visiblePeople.length}
                onPickSingle={() => {
                  const only = visiblePeople[0]
                  if (only) onPickPerson(only)
                }}
              />
            )}
            <ChoiceList label={`People in ${browsingDivision.name}`}>
              {visiblePeople.map((person, index) => (
                <ChoiceOption
                  key={person.id}
                  letter={optionLetter(index)}
                  label={person.name}
                  description={person.roleTitle}
                  leading={<PersonAvatar name={person.name} avatarUrl={person.avatarUrl} />}
                  selected={selected?.person.id === person.id}
                  onSelect={() => onPickPerson(person)}
                />
              ))}
              {visiblePeople.length === 0 && (
                <p className="py-2 text-sm text-muted-foreground">No one matches “{query}”.</p>
              )}
            </ChoiceList>
          </>
        )
      )}
    </QuestionLayout>
  )
}
