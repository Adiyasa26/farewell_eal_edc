import { CheckIcon, CircleAlertIcon, PencilIcon, ShieldAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { PersonAvatar } from '@/components/person-avatar'
import type { NominationCategory } from '@/lib/app-types'
import type { SelectedNominee } from './category-step'
import { QuestionLayout } from './question-layout'

export function ReviewStep({
  number,
  categories,
  getSelection,
  onEdit,
  onSubmit,
  confirmOpen,
  onConfirmOpenChange,
  submitting,
}: {
  number: number
  categories: NominationCategory[]
  getSelection: (categoryId: string) => SelectedNominee | null
  onEdit: (categoryIndex: number) => void
  onSubmit: () => void
  confirmOpen: boolean
  onConfirmOpenChange: (open: boolean) => void
  submitting: boolean
}) {
  const missing = categories.filter((category) => !getSelection(category.id))
  const isComplete = missing.length === 0

  return (
    <QuestionLayout
      number={number}
      title={
        <>
          Review your <strong className="font-semibold">nominations</strong>
        </>
      }
      emoji="📝"
      description="Check each pick before you submit. Use Edit to jump back to a category."
    >
      <Card className="gap-0 py-2">
        <CardContent className="px-0">
          <ul>
            {categories.map((category, index) => {
              const selection = getSelection(category.id)
              return (
                <li key={category.id}>
                  {index > 0 && <Separator />}
                  <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="text-sm font-medium text-muted-foreground">
                        {category.emoji && <span aria-hidden>{category.emoji} </span>}
                        {category.title}
                      </span>
                      {selection ? (
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PersonAvatar name={selection.person.name} avatarUrl={selection.person.avatarUrl} size="sm" />
                          <span className="truncate font-medium">{selection.person.name}</span>
                          <Badge variant="secondary" className="shrink-0">
                            {selection.division.name}
                          </Badge>
                        </div>
                      ) : (
                        <span className="flex items-center gap-1.5 text-sm text-destructive">
                          <CircleAlertIcon className="size-4" />
                          Not chosen yet
                        </span>
                      )}
                    </div>
                    <Button variant={selection ? 'ghost' : 'outline'} size="sm" onClick={() => onEdit(index)}>
                      <PencilIcon data-icon="inline-start" />
                      {selection ? 'Edit' : 'Choose'}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>

      <Alert>
        <ShieldAlertIcon />
        <AlertTitle>Submissions are final</AlertTitle>
        <AlertDescription>
          You can submit your ballot once. After that, your picks and your division are locked and cannot be changed.
        </AlertDescription>
      </Alert>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          className="px-5 text-base font-semibold shadow-sm"
          disabled={!isComplete || submitting}
          onClick={() => onConfirmOpenChange(true)}
        >
          Submit Nominations
          <CheckIcon data-icon="inline-end" />
        </Button>
        {!isComplete && (
          <span className="text-sm text-muted-foreground">
            {missing.length === 1 ? '1 category still needs a pick.' : `${missing.length} categories still need a pick.`}
          </span>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !submitting && onConfirmOpenChange(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit your nominations?</AlertDialogTitle>
            <AlertDialogDescription>
              This is a one-time submission. You will not be able to change your {categories.length}{' '}
              {categories.length === 1 ? 'pick' : 'picks'} afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Keep reviewing</AlertDialogCancel>
            <AlertDialogAction
              disabled={submitting}
              onClick={(event) => {
                // Keep the dialog open until the request finishes.
                event.preventDefault()
                onSubmit()
              }}
            >
              {submitting ? <Spinner data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
              Submit Nominations
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </QuestionLayout>
  )
}
