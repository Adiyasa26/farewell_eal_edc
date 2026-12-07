import { ArrowDownIcon, ArrowUpIcon, AwardIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { AdminCategory } from '@/lib/app-types'
import { createCategory, deleteCategory, reorderCategories, updateCategory } from '@/server/functions/admin'
import { CategoryDialog } from './category-dialog'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { useAdminAction } from './use-admin-action'

export function CategoriesTab({ categories }: { categories: AdminCategory[] }) {
  const { run, isBusy } = useAdminAction()
  const activeCount = categories.filter((category) => category.isActive).length

  function move(index: number, offset: -1 | 1) {
    const target = index + offset
    if (target < 0 || target >= categories.length) return
    const orderedIds = categories.map((category) => category.id)
    ;[orderedIds[index], orderedIds[target]] = [orderedIds[target], orderedIds[index]]
    void run('reorder', () => reorderCategories({ data: { orderedIds } }))
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Award categories</CardTitle>
        <CardDescription>
          {activeCount} of {categories.length} active. The ballot follows this order.
        </CardDescription>
        <CardAction>
          <CategoryDialog
            trigger={
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                Add category
              </Button>
            }
            onSave={(values) =>
              run('create', () => createCategory({ data: values }), `Added “${values.title}”.`)
            }
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {categories.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AwardIcon />
              </EmptyMedia>
              <EmptyTitle>No categories yet</EmptyTitle>
              <EmptyDescription>Add the awards colleagues will vote on.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Order</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="w-28">Active</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category, index) => (
                <TableRow key={category.id}>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move ${category.title} up`}
                        disabled={index === 0 || isBusy}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move ${category.title} down`}
                        disabled={index === categories.length - 1 || isBusy}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDownIcon />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <div className="flex items-start gap-3">
                      <span className="w-6 shrink-0 text-center text-lg" aria-hidden>
                        {category.emoji ?? '🏆'}
                      </span>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-medium">{category.title}</span>
                        {category.description && (
                          <span className="line-clamp-2 text-sm text-muted-foreground">{category.description}</span>
                        )}
                        {category.adminTiebreakWinnerPersonId && (
                          <Badge variant="outline" className="mt-1">
                            Admin tie-break set
                          </Badge>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={category.isActive}
                      aria-label={`${category.title} active`}
                      disabled={isBusy}
                      onCheckedChange={(checked) =>
                        void run(
                          `active-${category.id}`,
                          () =>
                            updateCategory({
                              data: {
                                id: category.id,
                                title: category.title,
                                emoji: category.emoji,
                                description: category.description,
                                isActive: checked,
                              },
                            }),
                          checked ? `“${category.title}” is on the ballot.` : `“${category.title}” is hidden.`,
                        )
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-0.5">
                      <CategoryDialog
                        category={category}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${category.title}`}>
                            <PencilIcon />
                          </Button>
                        }
                        onSave={(values) =>
                          run(
                            `edit-${category.id}`,
                            () => updateCategory({ data: { id: category.id, ...values } }),
                            'Category updated.',
                          )
                        }
                      />
                      <ConfirmDeleteDialog
                        title={`Delete “${category.title}”?`}
                        description="Every nomination cast in this category is deleted too. This cannot be undone."
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${category.title}`}>
                            <Trash2Icon />
                          </Button>
                        }
                        onConfirm={() =>
                          run(
                            `delete-${category.id}`,
                            () => deleteCategory({ data: { id: category.id } }),
                            'Category deleted.',
                          )
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
