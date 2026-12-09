import { LibraryIcon, PencilIcon, PlusIcon, SearchXIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import type { AdminCategoriesLibraryData, AdminCategoryLibraryItem } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { createCategory, deleteCategory, updateCategory } from '@/server/functions/admin'
import { AdminPageHeader } from './admin-shell'
import { CategoryLabel, categoryMatches } from './categories-tab'
import { CategoryDialog } from './category-dialog'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { useAdminAction } from './use-admin-action'

export function CategoriesLibrary({ data }: { data: AdminCategoriesLibraryData }) {
  const { run, isPending, isBusy } = useAdminAction()
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const categories = data.categories.filter((category) => categoryMatches(category, query))

  const newCategoryButton = (
    <CategoryDialog
      trigger={
        <Button disabled={isBusy}>
          {isPending('create-category') ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
          New category
        </Button>
      }
      onSave={(values) =>
        run('create-category', () => createCategory({ data: values }), `Added “${values.title}” to the library.`)
      }
    />
  )

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminPageHeader
        title="Category Library"
        description="Reusable award categories. Add them to any session's ballot from its Categories tab; edits here apply everywhere they are used."
        actions={newCategoryButton}
      />

      {data.categories.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <LibraryIcon />
            </EmptyMedia>
            <EmptyTitle>The library is empty</EmptyTitle>
            <EmptyDescription>Create award categories once and reuse them in every session.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newCategoryButton}</EmptyContent>
        </Empty>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Input
                type="search"
                value={search}
                placeholder="Search categories…"
                aria-label="Search categories"
                className="sm:max-w-sm"
                onChange={(event) => setSearch(event.target.value)}
              />
              <span className="text-sm text-muted-foreground tabular-nums">
                {query
                  ? `${categories.length} of ${pluralize(data.categories.length, 'category', 'categories')}`
                  : pluralize(data.categories.length, 'category', 'categories')}
              </span>
            </div>
            {categories.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchXIcon />
                  </EmptyMedia>
                  <EmptyTitle>No matches</EmptyTitle>
                  <EmptyDescription>No category matches “{search.trim()}”.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="grid min-w-0 gap-2 md:grid-cols-2">
                {categories.map((category) => (
                  <LibraryRow key={category.id} category={category} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function LibraryRow({ category }: { category: AdminCategoryLibraryItem }) {
  const { run, isPending, isBusy } = useAdminAction()
  const isRowPending = isPending(`edit-${category.id}`) || isPending(`delete-${category.id}`)

  return (
    <li
      className={cn(
        'flex min-w-0 items-start gap-2 rounded-lg border p-3 transition-opacity',
        isRowPending && 'opacity-60',
      )}
    >
      <CategoryLabel emoji={category.emoji} title={category.title} description={category.description}>
        <Badge variant={category.usageCount > 0 ? 'secondary' : 'outline'}>
          Used in {pluralize(category.usageCount, 'session')}
        </Badge>
      </CategoryLabel>
      <div className="flex shrink-0 gap-0.5">
        <CategoryDialog
          category={category}
          trigger={
            <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`Edit ${category.title}`}>
              {isPending(`edit-${category.id}`) ? <Spinner /> : <PencilIcon />}
            </Button>
          }
          onSave={(values) =>
            run(
              `edit-${category.id}`,
              () => updateCategory({ data: { id: category.id, ...values } }),
              'Category updated.',
              { affectsBootstrap: category.usageCount > 0 },
            )
          }
        />
        <ConfirmDeleteDialog
          title={`Delete “${category.title}” from the library?`}
          description={
            category.usageCount > 0
              ? `It is used in ${pluralize(category.usageCount, 'session')}. Deleting it removes it from every ballot and permanently deletes every vote cast in it. This cannot be undone.`
              : 'It is not used in any session. This cannot be undone.'
          }
          trigger={
            <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`Delete ${category.title}`}>
              {isPending(`delete-${category.id}`) ? <Spinner /> : <Trash2Icon />}
            </Button>
          }
          onConfirm={() =>
            run(`delete-${category.id}`, () => deleteCategory({ data: { id: category.id } }), 'Category deleted.', {
              affectsBootstrap: category.usageCount > 0,
            })
          }
        />
      </div>
    </li>
  )
}
