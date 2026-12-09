import { CopyIcon, GitForkIcon, InfoIcon } from 'lucide-react'
import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { pluralize } from '@/lib/format'
import { buildCopyName } from '@/lib/nominee-groups'
import { DialogActions, FormDialog, type DialogControlProps } from './people-dialogs'

const EMPTY_SOURCE = '__empty__'

/** Group shape used by copy targets (`getAdminNomineeGroupData().allGroups`). */
export interface GroupWithDivisions {
  id: string
  name: string
  divisions: Array<{ id: string; name: string }>
}

// ---------------------------------------------------------------------------
// Create / duplicate / edit a Nominee Group
// ---------------------------------------------------------------------------

export interface NomineeGroupFormValues {
  name: string
  description: string | null
  copyFromGroupId: string | null
}

interface GroupSourceOption {
  id: string
  name: string
  description: string | null
  divisionsCount?: number
  peopleCount?: number
}

export function NomineeGroupDialog({
  group,
  copyFromGroupId,
  groups,
  onSave,
  ...control
}: DialogControlProps & {
  /** Edit mode when set. */
  group?: { id: string; name: string; description: string | null }
  /** Pre-selects the group to duplicate. */
  copyFromGroupId?: string | null
  /** Every group: used for copy sources and unique copy names. */
  groups: GroupSourceOption[]
  onSave: (values: NomineeGroupFormValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <NomineeGroupForm
          group={group}
          copyFromGroupId={copyFromGroupId ?? null}
          groups={groups}
          onSave={async (values) => (await onSave(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function NomineeGroupForm({
  group,
  copyFromGroupId,
  groups,
  onSave,
}: {
  group?: { id: string; name: string; description: string | null }
  copyFromGroupId: string | null
  groups: GroupSourceOption[]
  onSave: (values: NomineeGroupFormValues) => Promise<unknown>
}) {
  const initialSource = copyFromGroupId ? groups.find((item) => item.id === copyFromGroupId) : undefined
  const existingNames = groups.map((item) => item.name)
  const [sourceId, setSourceId] = useState<string>(initialSource?.id ?? EMPTY_SOURCE)
  const [name, setName] = useState(
    group?.name ?? (initialSource ? buildCopyName(initialSource.name, existingNames) : ''),
  )
  const [nameTouched, setNameTouched] = useState(Boolean(group))
  const [description, setDescription] = useState(group?.description ?? initialSource?.description ?? '')
  const [pending, setPending] = useState(false)
  const isEdit = Boolean(group)
  const source = sourceId === EMPTY_SOURCE ? undefined : groups.find((item) => item.id === sourceId)
  const isValid = name.trim().length > 0

  function changeSource(nextId: string) {
    setSourceId(nextId)
    const next = nextId === EMPTY_SOURCE ? undefined : groups.find((item) => item.id === nextId)
    if (!nameTouched) setName(next ? buildCopyName(next.name, existingNames) : '')
    if (next && description.trim().length === 0) setDescription(next.description ?? '')
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onSave({
          name: name.trim(),
          description: description.trim() || null,
          copyFromGroupId: isEdit ? null : (source?.id ?? null),
        })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{isEdit ? 'Edit nominee group' : source ? 'Duplicate nominee group' : 'New nominee group'}</DialogTitle>
        <DialogDescription>
          A Nominee Group is a reusable set of divisions and people. Each session uses one group.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        {!isEdit && (
          <Field>
            <FieldLabel htmlFor="group-source">Start from</FieldLabel>
            <Select value={sourceId} onValueChange={changeSource}>
              <SelectTrigger id="group-source" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={EMPTY_SOURCE}>An empty group</SelectItem>
                </SelectGroup>
                {groups.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>Copy of an existing group</SelectLabel>
                    {groups.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                        {item.divisionsCount !== undefined &&
                          ` · ${pluralize(item.divisionsCount, 'division')}, ${pluralize(item.peopleCount ?? 0, 'person', 'people')}`}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>
            <FieldDescription>
              {source
                ? `Copies every division and person from “${source.name}”. The copy is independent — edits never affect the original.`
                : 'Add divisions and people after creating the group.'}
            </FieldDescription>
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="group-name">Name</FieldLabel>
          <Input
            id="group-name"
            value={name}
            maxLength={140}
            autoFocus
            placeholder="EDC Jakarta 2026"
            onChange={(event) => {
              setNameTouched(true)
              setName(event.target.value)
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="group-description">Description</FieldLabel>
          <Textarea
            id="group-description"
            value={description}
            maxLength={400}
            rows={2}
            placeholder="Optional"
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogActions
        pending={pending}
        disabled={!isValid}
        submitLabel={isEdit ? 'Save changes' : source ? 'Duplicate group' : 'Create group'}
      />
    </form>
  )
}

// ---------------------------------------------------------------------------
// Duplicate a division (with its people) into any group
// ---------------------------------------------------------------------------

export interface DuplicateDivisionValues {
  targetGroupId: string
  newName: string | null
  mergeIfExists: boolean
}

export function DuplicateDivisionDialog({
  division,
  currentGroupId,
  allGroups,
  onDuplicate,
  ...control
}: DialogControlProps & {
  division: { id: string; name: string; peopleCount: number }
  currentGroupId: string
  allGroups: GroupWithDivisions[]
  onDuplicate: (values: DuplicateDivisionValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <DuplicateDivisionForm
          division={division}
          currentGroupId={currentGroupId}
          allGroups={allGroups}
          onDuplicate={async (values) => (await onDuplicate(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function defaultDivisionCopyName(
  division: { name: string },
  target: GroupWithDivisions | undefined,
  currentGroupId: string,
): string {
  if (!target) return division.name
  // Inside the same group the name must differ; elsewhere keep it (merge is offered on conflicts).
  return target.id === currentGroupId
    ? buildCopyName(
        division.name,
        target.divisions.map((item) => item.name),
      )
    : division.name
}

function DuplicateDivisionForm({
  division,
  currentGroupId,
  allGroups,
  onDuplicate,
}: {
  division: { id: string; name: string; peopleCount: number }
  currentGroupId: string
  allGroups: GroupWithDivisions[]
  onDuplicate: (values: DuplicateDivisionValues) => Promise<unknown>
}) {
  const otherGroups = allGroups.filter((group) => group.id !== currentGroupId)
  const currentGroup = allGroups.find((group) => group.id === currentGroupId)
  const initialTarget = otherGroups[0] ?? currentGroup
  const [targetGroupId, setTargetGroupId] = useState(initialTarget?.id ?? '')
  const [name, setName] = useState(defaultDivisionCopyName(division, initialTarget, currentGroupId))
  const [nameTouched, setNameTouched] = useState(false)
  const [merge, setMerge] = useState(false)
  const [pending, setPending] = useState(false)

  const target = allGroups.find((group) => group.id === targetGroupId)
  const trimmedName = name.trim()
  const conflict = target?.divisions.find(
    (item) => item.name.trim().toLowerCase() === trimmedName.toLowerCase(),
  )
  const conflictIsSelf = conflict?.id === division.id
  const canMerge = Boolean(conflict) && !conflictIsSelf
  const isValid = Boolean(target) && trimmedName.length > 0 && (!conflict || (canMerge && merge))

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending || !target) return
        setPending(true)
        await onDuplicate({
          targetGroupId: target.id,
          newName: trimmedName === division.name ? null : trimmedName,
          mergeIfExists: Boolean(conflict) && merge,
        })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CopyIcon className="size-4" />
          Duplicate “{division.name}”
        </DialogTitle>
        <DialogDescription>
          Copies the division and its {pluralize(division.peopleCount, 'person', 'people')} into another Nominee Group.
          The copy is independent of the original.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="duplicate-division-target">Target nominee group</FieldLabel>
          <Select
            value={targetGroupId}
            onValueChange={(id) => {
              setTargetGroupId(id)
              setMerge(false)
              if (!nameTouched) {
                setName(
                  defaultDivisionCopyName(
                    division,
                    allGroups.find((group) => group.id === id),
                    currentGroupId,
                  ),
                )
              }
            }}
          >
            <SelectTrigger id="duplicate-division-target" className="w-full">
              <SelectValue placeholder="Choose a group" />
            </SelectTrigger>
            <SelectContent>
              {otherGroups.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Other groups</SelectLabel>
                  {otherGroups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name} · {pluralize(group.divisions.length, 'division')}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
              {currentGroup && (
                <SelectGroup>
                  <SelectLabel>This group</SelectLabel>
                  <SelectItem value={currentGroup.id}>{currentGroup.name} (as a renamed copy)</SelectItem>
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </Field>
        <Field data-invalid={conflict && !merge ? true : undefined}>
          <FieldLabel htmlFor="duplicate-division-name">Division name in target</FieldLabel>
          <Input
            id="duplicate-division-name"
            value={name}
            maxLength={120}
            aria-invalid={conflict && !merge ? true : undefined}
            onChange={(event) => {
              setNameTouched(true)
              setName(event.target.value)
            }}
          />
          {!conflict && <FieldDescription>Defaults to the source division name.</FieldDescription>}
        </Field>

        {conflict && target && (
          <Alert>
            <InfoIcon />
            <AlertTitle>
              “{target.name}” already has a division named “{conflict.name}”
            </AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
              {conflictIsSelf ? (
                <span>Enter a new name to create a separate copy inside this group.</span>
              ) : (
                <>
                  <span>Enter a different name to create a new division, or merge into the existing one.</span>
                  <Field orientation="horizontal">
                    <Checkbox
                      id="duplicate-division-merge"
                      checked={merge}
                      onCheckedChange={(checked) => setMerge(checked === true)}
                    />
                    <FieldContent>
                      <FieldLabel htmlFor="duplicate-division-merge">
                        Merge missing people into existing division
                      </FieldLabel>
                      <FieldDescription>People already there (matched by name) are skipped.</FieldDescription>
                    </FieldContent>
                  </Field>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
      </FieldGroup>
      <DialogActions
        pending={pending}
        disabled={!isValid}
        submitLabel={conflict && merge ? 'Merge people' : 'Duplicate division'}
      />
    </form>
  )
}

// ---------------------------------------------------------------------------
// Duplicate a person into any group's division
// ---------------------------------------------------------------------------

export function DuplicatePersonDialog({
  person,
  currentGroupId,
  allGroups,
  onDuplicate,
  ...control
}: DialogControlProps & {
  person: { id: string; name: string; divisionId: string }
  currentGroupId: string
  allGroups: GroupWithDivisions[]
  onDuplicate: (targetDivisionId: string) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <DuplicatePersonForm
          person={person}
          currentGroupId={currentGroupId}
          allGroups={allGroups}
          onDuplicate={async (targetDivisionId) => (await onDuplicate(targetDivisionId)) && close()}
        />
      )}
    </FormDialog>
  )
}

function DuplicatePersonForm({
  person,
  currentGroupId,
  allGroups,
  onDuplicate,
}: {
  person: { id: string; name: string; divisionId: string }
  currentGroupId: string
  allGroups: GroupWithDivisions[]
  onDuplicate: (targetDivisionId: string) => Promise<unknown>
}) {
  const divisionsFor = (groupId: string) =>
    (allGroups.find((group) => group.id === groupId)?.divisions ?? []).filter(
      (division) => division.id !== person.divisionId,
    )
  const initialGroup =
    allGroups.find((group) => group.id !== currentGroupId && group.divisions.length > 0) ??
    allGroups.find((group) => divisionsFor(group.id).length > 0)
  const [groupId, setGroupId] = useState(initialGroup?.id ?? '')
  const [divisionId, setDivisionId] = useState(initialGroup ? (divisionsFor(initialGroup.id)[0]?.id ?? '') : '')
  const [pending, setPending] = useState(false)
  const targetDivisions = groupId ? divisionsFor(groupId) : []
  const isValid = targetDivisions.some((division) => division.id === divisionId)

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onDuplicate(divisionId)
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CopyIcon className="size-4" />
          Duplicate {person.name}
        </DialogTitle>
        <DialogDescription>
          Adds a copy of this person (name, role and photo) to a division in any Nominee Group. The original stays
          where it is.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="duplicate-person-group">Target nominee group</FieldLabel>
          <Select
            value={groupId}
            onValueChange={(id) => {
              setGroupId(id)
              setDivisionId(divisionsFor(id)[0]?.id ?? '')
            }}
          >
            <SelectTrigger id="duplicate-person-group" className="w-full">
              <SelectValue placeholder="Choose a group" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {allGroups.map((group) => {
                  const count = divisionsFor(group.id).length
                  return (
                    <SelectItem key={group.id} value={group.id} disabled={count === 0}>
                      {group.name}
                      {group.id === currentGroupId ? ' (this group)' : ''} · {pluralize(count, 'division')}
                    </SelectItem>
                  )
                })}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="duplicate-person-division">Target division</FieldLabel>
          <Select value={divisionId} onValueChange={setDivisionId} disabled={targetDivisions.length === 0}>
            <SelectTrigger id="duplicate-person-division" className="w-full">
              <SelectValue placeholder="Choose a division" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {targetDivisions.map((division) => (
                  <SelectItem key={division.id} value={division.id}>
                    {division.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {targetDivisions.length === 0
              ? 'This group has no other divisions yet. Add one first.'
              : 'Blocked if someone with the same name is already in that division.'}
          </FieldDescription>
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel="Duplicate person" />
    </form>
  )
}

// ---------------------------------------------------------------------------
// Fork the session's group into a dedicated copy
// ---------------------------------------------------------------------------

export function ForkGroupDialog({
  groupName,
  sessionName,
  existingGroupNames,
  onFork,
  ...control
}: DialogControlProps & {
  groupName: string
  sessionName: string
  existingGroupNames: string[]
  onFork: (values: { name: string; description: string | null }) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <ForkGroupForm
          groupName={groupName}
          sessionName={sessionName}
          existingGroupNames={existingGroupNames}
          onFork={async (values) => (await onFork(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function ForkGroupForm({
  groupName,
  sessionName,
  existingGroupNames,
  onFork,
}: {
  groupName: string
  sessionName: string
  existingGroupNames: string[]
  onFork: (values: { name: string; description: string | null }) => Promise<unknown>
}) {
  const [name, setName] = useState(() => buildCopyName(`${groupName} · ${sessionName}`, existingGroupNames))
  const [description, setDescription] = useState(`Dedicated copy of “${groupName}” for ${sessionName}.`)
  const [pending, setPending] = useState(false)
  const isValid = name.trim().length > 0

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onFork({ name: name.trim(), description: description.trim() || null })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <GitForkIcon className="size-4" />
          Fork group for this session
        </DialogTitle>
        <DialogDescription>
          Copies every division and person in “{groupName}” into a new group and assigns it to “{sessionName}”. Later
          edits to either group never affect the other.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="fork-group-name">New group name</FieldLabel>
          <Input
            id="fork-group-name"
            value={name}
            maxLength={140}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="fork-group-description">Description</FieldLabel>
          <Textarea
            id="fork-group-description"
            value={description}
            maxLength={400}
            rows={2}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel="Fork group" />
    </form>
  )
}
