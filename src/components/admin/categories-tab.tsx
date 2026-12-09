import {
  ArrowDownIcon,
  ArrowUpIcon,
  AwardIcon,
  CheckIcon,
  LibraryIcon,
  ListPlusIcon,
  MinusCircleIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldLabel } from '@/components/ui/field'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import type { AdminLibraryCategory, AdminSession, AdminSessionCategory } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { moveItem } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import {
  addCategoryToSession,
  createCategory,
  deleteCategory,
  removeCategoryFromSession,
  reorderSessionCategories,
  toggleSessionCategory,
  updateCategory,
} from '@/server/functions/admin'
import { CategoryDialog } from './category-dialog'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { PanelHeader } from './panel-header'
import { useAdminAction } from './use-admin-action'

export function CategoriesTab({
  session,
  sessionCategories,
  libraryCategories,
}: {
  session: AdminSession
  sessionCategories: AdminSessionCategory[]
  libraryCategories: AdminLibraryCategory[]
}) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <SessionCategoriesCard
        session={session}
        sessionCategories={sessionCategories}
        libraryCategories={libraryCategories}
      />
      <LibraryCard session={session} libraryCategories={libraryCategories} />
    </div>
  )
}

function CategoryLabel({
  emoji,
  title,
  description,
  children,
}: {
  emoji: string | null
  title: string
  description: string | null
  children?: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <span className="w-6 shrink-0 text-center text-lg leading-6" aria-hidden>
        {emoji ?? '🏆'}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-medium break-words">{title}</span>
        {description && <span className="line-clamp-2 text-sm text-muted-foreground">{description}</span>}
        {children && <div className="flex flex-wrap gap-1.5 pt-0.5">{children}</div>}
      </div>
    </div>
  )
}

function SessionCategoriesCard({
  session,
  sessionCategories,
  libraryCategories,
}: {
  session: AdminSession
  sessionCategories: AdminSessionCategory[]
  libraryCategories: AdminLibraryCategory[]
}) {
  const { run, pendingKey, isBusy, isPending } = useAdminAction()
  const enabledCount = sessionCategories.filter((category) => category.isEnabled).length
  const available = libraryCategories.filter((category) => !category.inSelectedSession)
  const isReordering = pendingKey?.startsWith('reorder-') === true

  function move(index: number, offset: -1 | 1) {
    const category = sessionCategories[index]
    if (!category) return
    const orderedCategoryIds = moveItem(
      sessionCategories.map((item) => item.categoryId),
      index,
      offset,
    )
    const key = offset === -1 ? `reorder-up-${category.categoryId}` : `reorder-down-${category.categoryId}`
    void run(key, () => reorderSessionCategories({ data: { sessionId: session.id, orderedCategoryIds } }))
  }

  return (
    <Card>
      <PanelHeader
        title={<>Categories in {session.name}</>}
        description={`${enabledCount} of ${pluralize(sessionCategories.length, 'category', 'categories')} on the ballot. Voters answer them in this order.`}
        actions={
          <>
            <AddFromLibraryDialog session={session} available={available} />
            <CategoryDialog
              hint={`Saved to the reusable library and added to “${session.name}”.`}
              trigger={
                <Button size="sm">
                  <PlusIcon data-icon="inline-start" />
                  New category
                </Button>
              }
              onSave={(values) =>
                run(
                  'create',
                  () => createCategory({ data: { ...values, attachToSessionId: session.id } }),
                  `Added “${values.title}” to ${session.name}.`,
                )
              }
            />
          </>
        }
      />
      <CardContent>
        {sessionCategories.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AwardIcon />
              </EmptyMedia>
              <EmptyTitle>No categories in this session</EmptyTitle>
              <EmptyDescription>Add categories from the library, or create a new one.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className={cn('flex flex-col gap-2 transition-opacity', isReordering && 'opacity-60')}>
            {sessionCategories.map((category, index) => {
              const isRowPending =
                isPending(`enabled-${category.categoryId}`) ||
                isPending(`remove-${category.categoryId}`) ||
                isPending(`edit-${category.categoryId}`)
              return (
              <li
                key={category.sessionCategoryId}
                className={cn(
                  'flex min-w-0 flex-col gap-3 rounded-lg border p-3 transition-opacity sm:flex-row sm:items-center',
                  !category.isEnabled && 'bg-muted/40',
                  isRowPending && 'opacity-60',
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <div className="flex shrink-0 flex-col">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Move ${category.title} up`}
                      disabled={index === 0 || isBusy}
                      onClick={() => move(index, -1)}
                    >
                      {isPending(`reorder-up-${category.categoryId}`) ? <Spinner /> : <ArrowUpIcon />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Move ${category.title} down`}
                      disabled={index === sessionCategories.length - 1 || isBusy}
                      onClick={() => move(index, 1)}
                    >
                      {isPending(`reorder-down-${category.categoryId}`) ? <Spinner /> : <ArrowDownIcon />}
                    </Button>
                  </div>
                  <CategoryLabel emoji={category.emoji} title={category.title} description={category.description}>
                    {!category.isEnabled && <Badge variant="outline">Hidden from ballot</Badge>}
                    {category.adminTiebreakWinnerPersonId && <Badge variant="secondary">Admin tie-break set</Badge>}
                  </CategoryLabel>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <Field orientation="horizontal" className="w-auto">
                    <Switch
                      id={`enabled-${category.sessionCategoryId}`}
                      checked={category.isEnabled}
                      disabled={isBusy}
                      onCheckedChange={(checked) =>
                        void run(
                          `enabled-${category.categoryId}`,
                          () =>
                            toggleSessionCategory({
                              data: { sessionId: session.id, categoryId: category.categoryId, isEnabled: checked },
                            }),
                          checked ? `“${category.title}” is on the ballot.` : `“${category.title}” is hidden.`,
                          { affectsBootstrap: session.isActive },
                        )
                      }
                    />
                    <FieldLabel htmlFor={`enabled-${category.sessionCategoryId}`} className="text-sm font-normal">
                      On ballot
                    </FieldLabel>
                    {isPending(`enabled-${category.categoryId}`) && <Spinner />}
                  </Field>
                  <div className="flex gap-0.5">
                    <CategoryDialog
                      category={category}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${category.title}`}>
                          <PencilIcon />
                        </Button>
                      }
                      onSave={(values) =>
                        run(
                          `edit-${category.categoryId}`,
                          () => updateCategory({ data: { id: category.categoryId, ...values } }),
                          'Category updated.',
                        )
                      }
                    />
                    <ConfirmDeleteDialog
                      title={`Remove “${category.title}” from ${session.name}?`}
                      description="It stays in the reusable library and in other sessions. Votes already cast in this session are kept and come back if you add it again."
                      confirmLabel="Remove"
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${category.title} from session`}>
                          {isPending(`remove-${category.categoryId}`) ? <Spinner /> : <MinusCircleIcon />}
                        </Button>
                      }
                      onConfirm={() =>
                        run(
                          `remove-${category.categoryId}`,
                          () =>
                            removeCategoryFromSession({
                              data: { sessionId: session.id, categoryId: category.categoryId },
                            }),
                          `Removed “${category.title}” from this session.`,
                          { affectsBootstrap: session.isActive },
                        )
                      }
                    />
                  </div>
                </div>
              </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

function AddFromLibraryDialog({ session, available }: { session: AdminSession; available: AdminLibraryCategory[] }) {
  const { run, isPending, isBusy } = useAdminAction()
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ListPlusIcon data-icon="inline-start" />
          Add from library
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add from library</DialogTitle>
          <DialogDescription>Reuse a category in “{session.name}”. It is added at the end of the ballot.</DialogDescription>
        </DialogHeader>
        {available.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CheckIcon />
              </EmptyMedia>
              <EmptyTitle>Everything is already in this session</EmptyTitle>
              <EmptyDescription>Create a new category to grow the library.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="max-h-[60svh]">
            <ul className="flex flex-col gap-2 pr-3">
              {available.map((category) => (
                <li
                  key={category.id}
                  className={cn(
                    'flex min-w-0 items-center gap-3 rounded-lg border p-3 transition-opacity',
                    isPending(`add-${category.id}`) && 'opacity-60',
                  )}
                >
                  <CategoryLabel emoji={category.emoji} title={category.title} description={category.description} />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() =>
                      void run(
                        `add-${category.id}`,
                        () => addCategoryToSession({ data: { sessionId: session.id, categoryId: category.id } }),
                        `Added “${category.title}” to ${session.name}.`,
                        { affectsBootstrap: session.isActive },
                      )
                    }
                  >
                    {isPending(`add-${category.id}`) ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  )
}

function LibraryCard({ session, libraryCategories }: { session: AdminSession; libraryCategories: AdminLibraryCategory[] }) {
  const { run, isPending, isBusy } = useAdminAction()

  return (
    <Card>
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <LibraryIcon className="size-4 text-muted-foreground" />
            Reusable category library
          </span>
        }
        description={`${pluralize(libraryCategories.length, 'category', 'categories')} shared across every session.`}
        actions={
          <CategoryDialog
            trigger={
              <Button size="sm" variant="outline">
                <PlusIcon data-icon="inline-start" />
                Add to library
              </Button>
            }
            onSave={(values) => run('create-library', () => createCategory({ data: values }), `Added “${values.title}” to the library.`)}
          />
        }
      />
      <CardContent>
        {libraryCategories.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LibraryIcon />
              </EmptyMedia>
              <EmptyTitle>The library is empty</EmptyTitle>
              <EmptyDescription>Create award categories once and reuse them in every session.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-2">
            {libraryCategories.map((category) => {
              const isRowPending =
                isPending(`attach-${category.id}`) ||
                isPending(`edit-library-${category.id}`) ||
                isPending(`delete-${category.id}`)
              return (
              <li
                key={category.id}
                className={cn(
                  'flex min-w-0 flex-col gap-3 rounded-lg border p-3 transition-opacity sm:flex-row sm:items-center',
                  isRowPending && 'opacity-60',
                )}
              >
                <CategoryLabel emoji={category.emoji} title={category.title} description={category.description}>
                  <Badge variant="outline">Used in {pluralize(category.usageCount, 'session')}</Badge>
                  {category.inSelectedSession && (
                    <Badge variant="secondary">
                      <CheckIcon />
                      In this session
                    </Badge>
                  )}
                </CategoryLabel>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  {!category.inSelectedSession && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() =>
                        void run(
                          `attach-${category.id}`,
                          () => addCategoryToSession({ data: { sessionId: session.id, categoryId: category.id } }),
                          `Added “${category.title}” to ${session.name}.`,
                          { affectsBootstrap: session.isActive },
                        )
                      }
                    >
                      {isPending(`attach-${category.id}`) ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <PlusIcon data-icon="inline-start" />
                      )}
                      Add to session
                    </Button>
                  )}
                  <CategoryDialog
                    category={category}
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${category.title}`}>
                        <PencilIcon />
                      </Button>
                    }
                    onSave={(values) =>
                      run(
                        `edit-library-${category.id}`,
                        () => updateCategory({ data: { id: category.id, ...values } }),
                        'Category updated.',
                      )
                    }
                  />
                  <ConfirmDeleteDialog
                    title={`Delete “${category.title}” from the library?`}
                    description={
                      category.usageCount > 0
                        ? `It is used in ${pluralize(category.usageCount, 'session')}. Deleting it removes it from every ballot and deletes every vote cast in it. This cannot be undone.`
                        : 'It is not used in any session. This cannot be undone.'
                    }
                    trigger={
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${category.title}`}>
                        <Trash2Icon />
                      </Button>
                    }
                    onConfirm={() =>
                      run(
                        `delete-${category.id}`,
                        () => deleteCategory({ data: { id: category.id } }),
                        'Category deleted from the library.',
                        { affectsBootstrap: true },
                      )
                    }
                  />
                </div>
              </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
