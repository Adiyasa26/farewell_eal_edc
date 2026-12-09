import { GavelIcon, SaveIcon, XIcon } from 'lucide-react'
import { useRouteContext } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { LocalDateTime } from '@/components/local-date-time'
import { ChoiceList, ChoiceOption } from '@/components/nomination/choice-option'
import { PersonAvatar } from '@/components/person-avatar'
import { patchTiebreak } from '@/lib/admin-optimistic-updates'
import type { AdminSessionCategory } from '@/lib/app-types'
import { optionLetter } from '@/lib/format'
import type { CategoryResult } from '@/lib/grading'
import { clearAdminTiebreakWinner, setAdminTiebreakWinner } from '@/server/functions/admin'
import { useAdminAction } from './use-admin-action'

/**
 * Lets an admin pick the official winner among the finalists who are still
 * tied after the total-votes and cross-division tiers. Only `tiedFinalists`
 * are offered.
 */
export function TiebreakPicker({
  sessionId,
  result,
  category,
}: {
  sessionId: string
  result: CategoryResult
  category: AdminSessionCategory | undefined
}) {
  const { fire } = useAdminAction()
  const adminName = useRouteContext({
    from: '__root__',
    select: (context) => context.bootstrap.user?.displayName ?? context.bootstrap.user?.email ?? null,
  })
  const finalists = result.tiedFinalists
  const currentPick =
    category?.adminTiebreakWinnerPersonId &&
    finalists.some((finalist) => finalist.personId === category.adminTiebreakWinnerPersonId)
      ? category.adminTiebreakWinnerPersonId
      : null
  const [pick, setPick] = useState<string | null>(currentPick)
  const [note, setNote] = useState(category?.adminTiebreakNote ?? '')
  const isUnchanged = pick === currentPick && note.trim() === (category?.adminTiebreakNote ?? '').trim()

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-primary/40 bg-accent/40 p-4">
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-2 font-semibold">
          <GavelIcon className="size-4 text-primary" />
          Admin tie-breaker
        </span>
        <span className="text-sm text-muted-foreground">
          These finalists are tied on total votes and on votes from other divisions. Pick the official winner.
        </span>
        {currentPick && category?.adminTiebreakDecidedAt && (
          <span className="text-xs text-muted-foreground">
            Decided by {category.adminTiebreakDecidedBy ?? 'an admin'} on{' '}
            <LocalDateTime value={category.adminTiebreakDecidedAt} options={{ dateStyle: 'medium', timeStyle: 'short' }} />
          </span>
        )}
      </div>

      <ChoiceList label={`Tied finalists for ${result.categoryTitle}`}>
        {finalists.map((finalist, index) => (
          <ChoiceOption
            key={finalist.personId}
            letter={optionLetter(index)}
            label={finalist.personName}
            description={`${finalist.divisionName} · ${finalist.totalVotes} votes · ${finalist.crossDivisionVotes} from other divisions`}
            leading={<PersonAvatar name={finalist.personName} avatarUrl={finalist.personAvatarUrl} />}
            selected={pick === finalist.personId}
            onSelect={() => setPick(finalist.personId)}
          />
        ))}
      </ChoiceList>

      <Field>
        <FieldLabel htmlFor={`tiebreak-note-${result.categoryId}`}>Note</FieldLabel>
        <Textarea
          id={`tiebreak-note-${result.categoryId}`}
          value={note}
          rows={2}
          maxLength={500}
          placeholder="Optional. Shown on the public results card."
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldDescription>Explain the decision, for example the committee vote.</FieldDescription>
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!pick || isUnchanged}
          onClick={() => {
            if (!pick) return
            const trimmedNote = note.trim() || null
            void fire({
              key: `tiebreak-${result.categoryId}`,
              action: () =>
                setAdminTiebreakWinner({
                  data: { sessionId, categoryId: result.categoryId, personId: pick, note: trimmedNote },
                }),
              optimistic: patchTiebreak(result.categoryId, {
                adminTiebreakWinnerPersonId: pick,
                adminTiebreakNote: trimmedNote,
                adminTiebreakDecidedBy: adminName ?? category?.adminTiebreakDecidedBy ?? null,
                adminTiebreakDecidedAt: new Date().toISOString(),
              }),
              queueKey: `tiebreak:${sessionId}:${result.categoryId}`,
              coalesce: true,
              success: currentPick ? 'Tie-breaker updated.' : 'Winner selected.',
            })
          }}
        >
          <SaveIcon data-icon="inline-start" />
          {currentPick ? 'Update winner' : 'Set as winner'}
        </Button>
        {currentPick && (
          <Button
            variant="ghost"
            onClick={() =>
              void fire({
                key: `tiebreak-${result.categoryId}`,
                action: () => clearAdminTiebreakWinner({ data: { sessionId, categoryId: result.categoryId } }),
                optimistic: patchTiebreak(result.categoryId, {
                  adminTiebreakWinnerPersonId: null,
                  adminTiebreakNote: null,
                  adminTiebreakDecidedBy: null,
                  adminTiebreakDecidedAt: null,
                }),
                queueKey: `tiebreak:${sessionId}:${result.categoryId}`,
                coalesce: true,
                success: 'Tie-breaker cleared. The category is pending again.',
              })
            }
          >
            <XIcon data-icon="inline-start" />
            Clear decision
          </Button>
        )}
      </div>
    </div>
  )
}
