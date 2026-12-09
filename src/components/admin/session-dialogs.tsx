import { useState } from 'react'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { pluralize } from '@/lib/format'
import { buildCopyName } from '@/lib/nominee-groups'
import { DialogActions, FormDialog, type DialogControlProps } from './people-dialogs'

const DEFAULT_SUBTITLE = 'Celebrate the people who made this journey unforgettable.'
const NO_GROUP = '__none__'

/** A session that can be copied from (hub summaries or workspace `allSessions`). */
export interface SessionSourceOption {
  id: string
  name: string
  subtitle: string
  categoriesCount: number
  nomineeGroupName?: string | null
}

/** A nominee group that a new session can use. */
export interface NomineeGroupOption {
  id: string
  name: string
  divisionsCount: number
  peopleCount: number
}

/** Payload for `createSession`. */
export interface CreateSessionValues {
  name: string
  subtitle: string
  activate: boolean
  copyFromSessionId: string | null
  nomineeGroupId?: string | null
  includeAllCategories: boolean
}

/** New session: start fresh with a nominee group, or copy another session's setup. */
export function CreateSessionDialog({
  sessions,
  nomineeGroups,
  copyFromSessionId,
  onCreate,
  ...control
}: DialogControlProps & {
  sessions: SessionSourceOption[]
  nomineeGroups: NomineeGroupOption[]
  /** Pre-selects "Copy setup from" (used by Duplicate). */
  copyFromSessionId?: string | null
  onCreate: (values: CreateSessionValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <CreateSessionForm
          sessions={sessions}
          nomineeGroups={nomineeGroups}
          copyFromSessionId={copyFromSessionId ?? null}
          onCreate={async (values) => (await onCreate(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function CreateSessionForm({
  sessions,
  nomineeGroups,
  copyFromSessionId,
  onCreate,
}: {
  sessions: SessionSourceOption[]
  nomineeGroups: NomineeGroupOption[]
  copyFromSessionId: string | null
  onCreate: (values: CreateSessionValues) => Promise<unknown>
}) {
  const source = copyFromSessionId ? sessions.find((session) => session.id === copyFromSessionId) : undefined
  const [name, setName] = useState(
    source
      ? buildCopyName(
          source.name,
          sessions.map((session) => session.name),
        )
      : '',
  )
  const [subtitle, setSubtitle] = useState(source?.subtitle ?? DEFAULT_SUBTITLE)
  const [mode, setMode] = useState<'fresh' | 'copy'>(source ? 'copy' : 'fresh')
  const [copyFromId, setCopyFromId] = useState<string>(source?.id ?? sessions[0]?.id ?? '')
  const [groupId, setGroupId] = useState<string>(nomineeGroups[0]?.id ?? NO_GROUP)
  const [includeAllCategories, setIncludeAllCategories] = useState(true)
  const [activate, setActivate] = useState(false)
  const [pending, setPending] = useState(false)

  const canCopy = sessions.length > 0
  const copySource = sessions.find((session) => session.id === copyFromId)
  const isValid = name.trim().length > 0 && (mode === 'fresh' || Boolean(copySource))

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onCreate(
          mode === 'copy' && copySource
            ? {
                name: name.trim(),
                subtitle: subtitle.trim(),
                activate,
                copyFromSessionId: copySource.id,
                includeAllCategories: false,
              }
            : {
                name: name.trim(),
                subtitle: subtitle.trim(),
                activate,
                copyFromSessionId: null,
                nomineeGroupId: groupId === NO_GROUP ? null : groupId,
                includeAllCategories,
              },
        )
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{source ? 'Duplicate session' : 'Create session'}</DialogTitle>
        <DialogDescription>
          Each session uses one Nominee Group and a ballot of reusable categories. Votes always start empty.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="session-name">Name</FieldLabel>
          <Input
            id="session-name"
            value={name}
            maxLength={160}
            autoFocus
            placeholder="EAL EDC FAREWELL 2026"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="session-subtitle">Subtitle</FieldLabel>
          <Textarea
            id="session-subtitle"
            value={subtitle}
            maxLength={400}
            rows={2}
            onChange={(event) => setSubtitle(event.target.value)}
          />
        </Field>

        <FieldSet className="gap-4">
          <FieldLegend variant="label">Setup</FieldLegend>
          <RadioGroup value={mode} onValueChange={(value) => setMode(value === 'copy' ? 'copy' : 'fresh')}>
            <Field orientation="horizontal">
              <RadioGroupItem value="fresh" id="session-mode-fresh" />
              <FieldContent>
                <FieldLabel htmlFor="session-mode-fresh">Start fresh</FieldLabel>
                <FieldDescription>Pick a Nominee Group and start from the category library.</FieldDescription>
              </FieldContent>
            </Field>
            <Field orientation="horizontal" data-disabled={!canCopy || undefined}>
              <RadioGroupItem value="copy" id="session-mode-copy" disabled={!canCopy} />
              <FieldContent>
                <FieldLabel htmlFor="session-mode-copy">Copy setup from an existing session</FieldLabel>
                <FieldDescription>Reuses its Nominee Group, categories, order and ballot toggles.</FieldDescription>
              </FieldContent>
            </Field>
          </RadioGroup>

          {mode === 'fresh' ? (
            <>
              <Field>
                <FieldLabel htmlFor="session-group">Nominee Group</FieldLabel>
                <Select value={groupId} onValueChange={setGroupId}>
                  <SelectTrigger id="session-group" className="w-full">
                    <SelectValue placeholder="Choose a nominee group" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {nomineeGroups.map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.name} · {pluralize(group.divisionsCount, 'division')},{' '}
                          {pluralize(group.peopleCount, 'person', 'people')}
                        </SelectItem>
                      ))}
                      <SelectItem value={NO_GROUP}>No group yet (assign later)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {nomineeGroups.length === 0
                    ? 'No nominee groups exist yet. Create one in Nominees, then assign it to this session.'
                    : 'Voters register to a division in this group. You can switch groups until the first voter registers.'}
                </FieldDescription>
              </Field>
              <Field orientation="horizontal">
                <Checkbox
                  id="session-include-all"
                  checked={includeAllCategories}
                  onCheckedChange={(checked) => setIncludeAllCategories(checked === true)}
                />
                <FieldContent>
                  <FieldLabel htmlFor="session-include-all">Include every library category</FieldLabel>
                  <FieldDescription>Attach the whole category library now. You can fine-tune it afterwards.</FieldDescription>
                </FieldContent>
              </Field>
            </>
          ) : (
            <Field>
              <FieldLabel htmlFor="session-copy-from">Copy from</FieldLabel>
              <Select value={copyFromId} onValueChange={setCopyFromId}>
                <SelectTrigger id="session-copy-from" className="w-full">
                  <SelectValue placeholder="Pick a session" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sessions.map((session) => (
                      <SelectItem key={session.id} value={session.id}>
                        {session.name} · {pluralize(session.categoriesCount, 'category', 'categories')}
                        {session.nomineeGroupName ? ` · ${session.nomineeGroupName}` : ''}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          )}
        </FieldSet>

        <Field orientation="horizontal">
          <Switch id="session-activate" checked={activate} onCheckedChange={setActivate} />
          <FieldContent>
            <FieldLabel htmlFor="session-activate">Make live to voters</FieldLabel>
            <FieldDescription>Voters immediately switch to this session.</FieldDescription>
          </FieldContent>
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel={source ? 'Duplicate' : 'Create session'} />
    </form>
  )
}

export interface EditSessionValues {
  name: string
  subtitle: string
}

export function EditSessionDialog({
  session,
  onSave,
  ...control
}: DialogControlProps & {
  session: { name: string; subtitle: string }
  onSave: (values: EditSessionValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => <EditSessionForm session={session} onSave={async (values) => (await onSave(values)) && close()} />}
    </FormDialog>
  )
}

function EditSessionForm({
  session,
  onSave,
}: {
  session: { name: string; subtitle: string }
  onSave: (values: EditSessionValues) => Promise<unknown>
}) {
  const [name, setName] = useState(session.name)
  const [subtitle, setSubtitle] = useState(session.subtitle)
  const [pending, setPending] = useState(false)
  const isValid = name.trim().length > 0

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onSave({ name: name.trim(), subtitle: subtitle.trim() })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>Edit session</DialogTitle>
        <DialogDescription>Shown in the header, on the ballot and on the results page.</DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="edit-session-name">Name</FieldLabel>
          <Input
            id="edit-session-name"
            value={name}
            maxLength={160}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="edit-session-subtitle">Subtitle</FieldLabel>
          <Textarea
            id="edit-session-subtitle"
            value={subtitle}
            maxLength={400}
            rows={3}
            onChange={(event) => setSubtitle(event.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogActions pending={pending} disabled={!isValid} submitLabel="Save changes" />
    </form>
  )
}
