import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'

export interface CategoryFormValues {
  title: string
  emoji: string | null
  description: string | null
}

/** Library fields shared by session ballot rows and library rows. */
export type CategoryLike = CategoryFormValues

/** Add / edit an award category. The form resets each time the dialog opens. */
export function CategoryDialog({
  trigger,
  category,
  hint,
  onSave,
}: {
  trigger: ReactNode
  category?: CategoryLike
  hint?: string
  onSave: (values: CategoryFormValues) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        {open && (
          <CategoryForm
            category={category}
            hint={hint}
            onSave={async (values) => {
              const ok = await onSave(values)
              if (ok) setOpen(false)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CategoryForm({
  category,
  hint,
  onSave,
}: {
  category?: CategoryLike
  hint?: string
  onSave: (values: CategoryFormValues) => Promise<void>
}) {
  const [title, setTitle] = useState(category?.title ?? '')
  const [emoji, setEmoji] = useState(category?.emoji ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  const [pending, setPending] = useState(false)
  const isValid = title.trim().length > 0

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onSave({
          title: title.trim(),
          emoji: emoji.trim() || null,
          description: description.trim() || null,
        })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{category ? 'Edit category' : 'New award category'}</DialogTitle>
        <DialogDescription>
          {hint ??
            (category
              ? 'Changes apply to every session that uses this category.'
              : 'New categories are saved to the reusable library.')}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <div className="grid grid-cols-[5rem_1fr] gap-3">
          <Field>
            <FieldLabel htmlFor="category-emoji">Emoji</FieldLabel>
            <Input
              id="category-emoji"
              value={emoji}
              maxLength={16}
              placeholder="☀️"
              className="text-center text-lg"
              onChange={(event) => setEmoji(event.target.value)}
            />
          </Field>
          <Field data-invalid={!isValid && title.length > 0 ? true : undefined}>
            <FieldLabel htmlFor="category-title">Title</FieldLabel>
            <Input
              id="category-title"
              value={title}
              maxLength={140}
              placeholder="Si Paling Pagi"
              autoFocus
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="category-description">Description</FieldLabel>
          <Textarea
            id="category-description"
            value={description}
            maxLength={400}
            rows={3}
            placeholder="Always the first one in the office."
            onChange={(event) => setDescription(event.target.value)}
          />
          <FieldDescription>Shown as the subtitle on the ballot.</FieldDescription>
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={!isValid || pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {category ? 'Save changes' : 'Add category'}
        </Button>
      </DialogFooter>
    </form>
  )
}
