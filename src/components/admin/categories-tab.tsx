import {
  ArrowDownIcon,
  ArrowUpIcon,
  AwardIcon,
  CheckIcon,
  ListPlusIcon,
  MinusCircleIcon,
  PencilIcon,
  PlusIcon,
  SearchXIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import type { AdminLibraryCategory, AdminSession, AdminSessionCategory, AdminSessionData } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { moveItem } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import {
  addCategoriesToSession,
  createCategory,
  removeCategoryFromSession,
  reorderSessionCategories,
  toggleSessionCategory,
  updateCategory,
} from '@/server/functions/admin'
import { CategoryDialog } from './category-dialog'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { PanelHeader } from './panel-header'
import { useAdminAction } from './use-admin-action'

/** The session's ballot: order, on/off toggles, edit, remove and add from the library. */
export function CategoriesTab({ data }: { data: AdminSessionData }) {
  return (
    <SessionCategoriesCard
      session={data.session}
      sessionCategories={data.sessionCategories}
      libraryCategories={data.libraryCategories}
    />
  )
}

/** Matches a category by title or description (case-insensitive). */
export function categoryMatches(category: { title: string; description: string | null }, query: string): boolean {
  if (!query) return true
  return category.title.toLowerCase().includes(query) || (category.description ?? '').toLowerCase().includes(query)
}

export function CategoryLabel({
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
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ListPlusIcon data-icon="inline-start" />
          Add from library
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        {open && <AddFromLibraryForm session={session} available={available} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AddFromLibraryForm({
  session,
  available,
  onDone,
}: {
  session: AdminSession
  available: AdminLibraryCategory[]
  onDone: () => void
}) {
  const { run, isPending } = useAdminAction()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const query = search.trim().toLowerCase()
  const visible = available.filter((category) => categoryMatches(category, query))
  const pending = isPending('add-categories')
  const allVisibleSelected = visible.length > 0 && visible.every((category) => selected.has(category.id))

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function toggleAllVisible(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      for (const category of visible) {
        if (checked) next.add(category.id)
        else next.delete(category.id)
      }
      return next
    })
  }

  // Keep library order so the ballot order matches what admins saw.
  const selectedIds = available.filter((category) => selected.has(category.id)).map((category) => category.id)

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (selectedIds.length === 0 || pending) return
        const ok = await run(
          'add-categories',
          () => addCategoriesToSession({ data: { sessionId: session.id, categoryIds: selectedIds } }),
          (result) => `Added ${pluralize(result.addedCount, 'category', 'categories')} to ${session.name}.`,
          { affectsBootstrap: session.isActive },
        )
        if (ok) onDone()
      }}
    >
      <DialogHeader>
        <DialogTitle>Add from library</DialogTitle>
        <DialogDescription>
          Pick reusable categories for “{session.name}”. They are added to the end of the ballot.
        </DialogDescription>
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
        <>
          <Input
            type="search"
            value={search}
            autoFocus
            placeholder="Search categories…"
            aria-label="Search library categories"
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="flex items-center justify-between gap-2 text-sm">
            <Field orientation="horizontal" className="w-auto">
              <Checkbox
                id="library-select-all"
                checked={allVisibleSelected}
                disabled={visible.length === 0 || pending}
                onCheckedChange={(checked) => toggleAllVisible(checked === true)}
              />
              <FieldLabel htmlFor="library-select-all" className="font-normal">
                Select all{query ? ' matches' : ''}
              </FieldLabel>
            </Field>
            <span className="text-muted-foreground tabular-nums">{selectedIds.length} selected</span>
          </div>
          {visible.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No matches</EmptyTitle>
                <EmptyDescription>No available category matches “{search.trim()}”.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ScrollArea className="max-h-[45svh]">
              <ul className={cn('flex flex-col gap-2 pr-3 transition-opacity', pending && 'opacity-60')}>
                {visible.map((category) => {
                  const id = `library-pick-${category.id}`
                  const checked = selected.has(category.id)
                  return (
                    <li key={category.id}>
                      <Field
                        orientation="horizontal"
                        className={cn('rounded-lg border p-3', checked && 'border-primary/50 bg-accent/40')}
                      >
                        <Checkbox
                          id={id}
                          checked={checked}
                          disabled={pending}
                          onCheckedChange={(value) => toggle(category.id, value === true)}
                        />
                        <FieldLabel htmlFor={id} className="min-w-0 flex-1 cursor-pointer font-normal">
                          <CategoryLabel emoji={category.emoji} title={category.title} description={category.description}>
                            <Badge variant="outline">Used in {pluralize(category.usageCount, 'session')}</Badge>
                          </CategoryLabel>
                        </FieldLabel>
                      </Field>
                    </li>
                  )
                })}
              </ul>
            </ScrollArea>
          )}
        </>
      )}

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={selectedIds.length === 0 || pending}>
          {pending ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
          {selectedIds.length > 0 ? `Add ${pluralize(selectedIds.length, 'category', 'categories')}` : 'Add categories'}
        </Button>
      </DialogFooter>
    </form>
  )
}
