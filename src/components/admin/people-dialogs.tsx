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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'

/** Dialog shell that remounts its form on every open so fields start fresh. */
export interface DialogControlProps {
  /** Omit when the dialog is opened from elsewhere (e.g. a dropdown item). */
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function FormDialog({
  trigger,
  open: controlledOpen,
  onOpenChange,
  children,
  className,
}: DialogControlProps & {
  children: (close: () => void) => ReactNode
  className?: string
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const open = controlledOpen ?? uncontrolledOpen
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className={className}>{open && children(() => setOpen(false))}</DialogContent>
    </Dialog>
  )
}

export function DialogActions({ pending, disabled, submitLabel }: { pending: boolean; disabled: boolean; submitLabel: string }) {
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button type="button" variant="outline" disabled={pending}>
          Cancel
        </Button>
      </DialogClose>
      <Button type="submit" disabled={disabled || pending}>
        {pending && <Spinner data-icon="inline-start" />}
        {submitLabel}
      </Button>
    </DialogFooter>
  )
}

export interface DivisionFormValues {
  name: string
  description: string | null
}

/** Minimal division shape the dialogs need (group workspace or session data). */
export interface DivisionLike {
  id: string
  name: string
  description?: string | null
}

/** Minimal person shape the dialogs need. */
export interface PersonLike {
  id: string
  divisionId: string
  name: string
  roleTitle: string | null
  avatarUrl: string | null
}

export function DivisionDialog({
  division,
  onSave,
  ...control
}: DialogControlProps & {
  division?: DivisionLike
  onSave: (values: DivisionFormValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => <DivisionForm division={division} onSave={async (values) => (await onSave(values)) && close()} />}
    </FormDialog>
  )
}

function DivisionForm({
  division,
  onSave,
}: {
  division?: DivisionLike
  onSave: (values: DivisionFormValues) => Promise<unknown>
}) {
  const [name, setName] = useState(division?.name ?? '')
  const [description, setDescription] = useState(division?.description ?? '')
  const [pending, setPending] = useState(false)
  const isValid = name.trim().length > 0

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onSave({ name: name.trim(), description: description.trim() || null })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{division ? 'Edit division' : 'Add division'}</DialogTitle>
        <DialogDescription>Voters pick their home division; nominees are grouped by division.</DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="division-name">Name</FieldLabel>
          <Input
            id="division-name"
            value={name}
            maxLength={120}
            autoFocus
            placeholder="Finance"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="division-description">Description</FieldLabel>
          <Input
            id="division-description"
            value={description}
            maxLength={300}
            placeholder="Optional"
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel={division ? 'Save changes' : 'Add division'} />
    </form>
  )
}

export interface PersonFormValues {
  divisionId: string
  name: string
  roleTitle: string | null
  avatarUrl: string | null
}

export function PersonDialog({
  person,
  defaultDivisionId,
  divisions,
  onSave,
  ...control
}: DialogControlProps & {
  person?: PersonLike
  defaultDivisionId: string
  /** Only divisions the person may live in (the same nominee group). */
  divisions: DivisionLike[]
  onSave: (values: PersonFormValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <PersonForm
          person={person}
          defaultDivisionId={defaultDivisionId}
          divisions={divisions}
          onSave={async (values) => (await onSave(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function PersonForm({
  person,
  defaultDivisionId,
  divisions,
  onSave,
}: {
  person?: PersonLike
  defaultDivisionId: string
  divisions: DivisionLike[]
  onSave: (values: PersonFormValues) => Promise<unknown>
}) {
  const [name, setName] = useState(person?.name ?? '')
  const [roleTitle, setRoleTitle] = useState(person?.roleTitle ?? '')
  const [avatarUrl, setAvatarUrl] = useState(person?.avatarUrl ?? '')
  const [divisionId, setDivisionId] = useState(person?.divisionId ?? defaultDivisionId)
  const [pending, setPending] = useState(false)
  const avatarInvalid = avatarUrl.trim().length > 0 && !isValidUrl(avatarUrl.trim())
  const isValid = name.trim().length > 0 && !avatarInvalid && divisionId.length > 0

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onSave({
          divisionId,
          name: name.trim(),
          roleTitle: roleTitle.trim() || null,
          avatarUrl: avatarUrl.trim() || null,
        })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{person ? 'Edit person' : 'Add person'}</DialogTitle>
        <DialogDescription>
          {person ? 'Change details or move this person to another division in this group.' : 'Add someone who can be nominated.'}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="person-name">Full name</FieldLabel>
          <Input
            id="person-name"
            value={name}
            maxLength={140}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="person-role">Role title</FieldLabel>
          <Input
            id="person-role"
            value={roleTitle}
            maxLength={140}
            placeholder="Optional"
            onChange={(event) => setRoleTitle(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="person-division">Division</FieldLabel>
          <Select value={divisionId} onValueChange={setDivisionId}>
            <SelectTrigger id="person-division" className="w-full">
              <SelectValue placeholder="Choose a division" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {divisions.map((division) => (
                  <SelectItem key={division.id} value={division.id}>
                    {division.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field data-invalid={avatarInvalid || undefined}>
          <FieldLabel htmlFor="person-avatar">Photo URL</FieldLabel>
          <Input
            id="person-avatar"
            type="url"
            value={avatarUrl}
            placeholder="https://…"
            aria-invalid={avatarInvalid || undefined}
            onChange={(event) => setAvatarUrl(event.target.value)}
          />
          <FieldDescription>{avatarInvalid ? 'Enter a full http(s) URL.' : 'Optional. Initials are used otherwise.'}</FieldDescription>
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel={person ? 'Save changes' : 'Add person'} />
    </form>
  )
}

export function BulkAddPeopleDialog({
  divisionName,
  onSave,
  ...control
}: DialogControlProps & {
  divisionName: string
  onSave: (names: string[]) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <BulkAddForm divisionName={divisionName} onSave={async (names) => (await onSave(names)) && close()} />
      )}
    </FormDialog>
  )
}

function BulkAddForm({
  divisionName,
  onSave,
}: {
  divisionName: string
  onSave: (names: string[]) => Promise<unknown>
}) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const names = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (names.length === 0 || pending) return
        setPending(true)
        await onSave(names)
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>Bulk add to {divisionName}</DialogTitle>
        <DialogDescription>One name per line. Names already in this division are skipped.</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel htmlFor="bulk-names">Names</FieldLabel>
        <Textarea
          id="bulk-names"
          value={text}
          rows={10}
          autoFocus
          placeholder={'Ayu Lestari\nBudi Santoso\nCitra Dewi'}
          className="font-mono text-sm"
          onChange={(event) => setText(event.target.value)}
        />
        <FieldDescription>
          {names.length === 1 ? '1 name ready to add.' : `${names.length} names ready to add.`}
        </FieldDescription>
      </Field>
      <DialogActions
        pending={pending}
        disabled={names.length === 0}
        submitLabel={names.length > 0 ? `Add ${names.length}` : 'Add people'}
      />
    </form>
  )
}
