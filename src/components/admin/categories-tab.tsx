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
import { Switch } from '@/components/ui/switch'
import {
  patchAddCategoryToSession,
  patchCategoryEnabled,
  patchDeleteCategory,
  patchInsertCategory,
  patchRemoveCategoryFromSession,
  patchReorderSessionCategories,
  patchUpdateCategory,
} from '@/lib/admin-optimistic-updates'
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
import { CategoryDialog, type CategoryFormValues } from './category-dialog'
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

/** Shared optimistic category mutations for both cards. */
function useCategoryMutations(session: AdminSession) {
  const { mutate, fire } = useAdminAction()

  return {
    /** Server id needed: waits for the create call only, then inserts the row at once. */
    create: (values: CategoryFormValues, attach: boolean) =>
      mutate({
        key: attach ? 'create' : 'create-library',
        action: () => createCategory({ data: { ...values, attachToSessionId: attach ? session.id : null } }),
        onResult: (created) => patchInsertCategory(created, created.attachedToSessionId),
        success: attach ? `Added “${values.title}” to ${session.name}.` : `Added “${values.title}” to the library.`,
      }),
    update: (categoryId: string, values: CategoryFormValues) =>
      fire({
        key: `edit-${categoryId}`,
        action: () => updateCategory({ data: { id: categoryId, ...values } }),
        optimistic: patchUpdateCategory(categoryId, values),
        queueKey: `category:${categoryId}`,
        coalesce: true,
        success: 'Category updated.',
      }),
    attach: (category: { id: string; title: string }) =>
      mutate({
        key: `attach-${category.id}`,
        action: () => addCategoryToSession({ data: { sessionId: session.id, categoryId: category.id } }),
        optimistic: patchAddCategoryToSession(session.id, category.id),
        queueKey: `session-category:${session.id}:${category.id}`,
        success: `Added “${category.title}” to ${session.name}.`,
      }),
    detach: (category: { categoryId: string; title: string }) =>
      fire({
        key: `remove-${category.categoryId}`,
        action: () => removeCategoryFromSession({ data: { sessionId: session.id, categoryId: category.categoryId } }),
        optimistic: patchRemoveCategoryFromSession(session.id, category.categoryId),
        queueKey: `session-category:${session.id}:${category.categoryId}`,
        success: `Removed “${category.title}” from this session.`,
      }),
    remove: (categoryId: string) =>
      fire({
        key: `delete-${categoryId}`,
        action: () => deleteCategory({ data: { id: categoryId } }),
        optimistic: patchDeleteCategory(categoryId),
        queueKey: `category:${categoryId}`,
        success: 'Category deleted from the library.',
      }),
  }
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
  const { mutate } = useAdminAction()
  const categories = useCategoryMutations(session)
  const enabledCount = sessionCategories.filter((category) => category.isEnabled).length
  const available = libraryCategories.filter((category) => !category.inSelectedSession)

  function move(index: number, offset: -1 | 1) {
    // Computed from the optimistic order, so back-to-back clicks build on each other.
    const orderedCategoryIds = moveItem(
      sessionCategories.map((category) => category.categoryId),
      index,
      offset,
    )
    void mutate({
      key: 'reorder',
      action: () => reorderSessionCategories({ data: { sessionId: session.id, orderedCategoryIds } }),
      optimistic: patchReorderSessionCategories(session.id, orderedCategoryIds),
      // One request at a time, newest order wins: an older response can never revert a newer click.
      queueKey: `reorder-categories:${session.id}`,
      coalesce: true,
    })
  }

  function setEnabled(category: AdminSessionCategory, isEnabled: boolean) {
    void mutate({
      key: `enabled-${category.categoryId}`,
      action: () =>
        toggleSessionCategory({ data: { sessionId: session.id, categoryId: category.categoryId, isEnabled } }),
      optimistic: patchCategoryEnabled(session.id, category.categoryId, isEnabled),
      queueKey: `category-enabled:${session.id}:${category.categoryId}`,
      coalesce: true,
      success: isEnabled ? `“${category.title}” is on the ballot.` : `“${category.title}” is hidden.`,
    })
  }

  return (
    <Card>
      <PanelHeader
        title={<>Categories in {session.name}</>}
        description={`${enabledCount} of ${pluralize(sessionCategories.length, 'category', 'categories')} on the ballot. Voters answer them in this order.`}
        actions={
          <>
            <AddFromLibraryDialog session={session} available={available} onAdd={categories.attach} />
            <CategoryDialog
              hint={`Saved to the reusable library and added to “${session.name}”.`}
              trigger={
                <Button size="sm">
                  <PlusIcon data-icon="inline-start" />
                  New category
                </Button>
              }
              onSave={(values) => categories.create(values, true)}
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
          <ol className="flex flex-col gap-2">
            {sessionCategories.map((category, index) => (
              <li
                key={category.categoryId}
                className={cn(
                  'flex min-w-0 flex-col gap-3 rounded-lg border p-3 transition-colors sm:flex-row sm:items-center',
                  !category.isEnabled && 'bg-muted/40',
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <div className="flex shrink-0 flex-col">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Move ${category.title} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Move ${category.title} down`}
                      disabled={index === sessionCategories.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownIcon />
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
                      id={`enabled-${category.categoryId}`}
                      checked={category.isEnabled}
                      onCheckedChange={(checked) => setEnabled(category, checked)}
                    />
                    <FieldLabel htmlFor={`enabled-${category.categoryId}`} className="text-sm font-normal">
                      On ballot
                    </FieldLabel>
                  </Field>
                  <div className="flex gap-0.5">
                    <CategoryDialog
                      category={category}
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${category.title}`}>
                          <PencilIcon />
                        </Button>
                      }
                      onSave={(values) => categories.update(category.categoryId, values)}
                    />
                    <ConfirmDeleteDialog
                      title={`Remove “${category.title}” from ${session.name}?`}
                      description="It stays in the reusable library and in other sessions. Votes already cast in this session are kept and come back if you add it again."
                      confirmLabel="Remove"
                      trigger={
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${category.title} from session`}>
                          <MinusCircleIcon />
                        </Button>
                      }
                      onConfirm={() => categories.detach(category)}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

function AddFromLibraryDialog({
  session,
  available,
  onAdd,
}: {
  session: AdminSession
  available: AdminLibraryCategory[]
  onAdd: (category: AdminLibraryCategory) => Promise<boolean>
}) {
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
              {/* Added rows leave this list at once (optimistic), so several can be added back-to-back. */}
              {available.map((category) => (
                <li key={category.id} className="flex min-w-0 items-center gap-3 rounded-lg border p-3">
                  <CategoryLabel emoji={category.emoji} title={category.title} description={category.description} />
                  <Button size="sm" variant="secondary" onClick={() => void onAdd(category)}>
                    <PlusIcon data-icon="inline-start" />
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
  const categories = useCategoryMutations(session)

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
            onSave={(values) => categories.create(values, false)}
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
            {libraryCategories.map((category) => (
              <li
                key={category.id}
                className="flex min-w-0 flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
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
                    <Button size="sm" variant="secondary" onClick={() => void categories.attach(category)}>
                      <PlusIcon data-icon="inline-start" />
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
                    onSave={(values) => categories.update(category.id, values)}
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
                    onConfirm={() => categories.remove(category.id)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
