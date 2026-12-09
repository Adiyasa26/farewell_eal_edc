import { useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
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
import type { AdminSessionSummary } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { DialogActions, FormDialog, type DialogControlProps } from './people-dialogs'

const DEFAULT_SUBTITLE = 'Celebrate the people who made this journey unforgettable.'

export interface CreateSessionValues {
  name: string
  subtitle: string
  activate: boolean
  copyFromSessionId: string | null
  includeAllDivisions: boolean
  includeAllCategories: boolean
}

/** New session: reuse another session's setup or start from the whole library. */
export function CreateSessionDialog({
  sessions,
  copyFromSessionId,
  onCreate,
  ...control
}: DialogControlProps & {
  sessions: AdminSessionSummary[]
  /** Pre-selects "Reuse setup from" (used by Duplicate). */
  copyFromSessionId?: string | null
  onCreate: (values: CreateSessionValues) => Promise<boolean>
}) {
  return (
    <FormDialog {...control}>
      {(close) => (
        <CreateSessionForm
          sessions={sessions}
          copyFromSessionId={copyFromSessionId ?? null}
          onCreate={async (values) => (await onCreate(values)) && close()}
        />
      )}
    </FormDialog>
  )
}

function CreateSessionForm({
  sessions,
  copyFromSessionId,
  onCreate,
}: {
  sessions: AdminSessionSummary[]
  copyFromSessionId: string | null
  onCreate: (values: CreateSessionValues) => Promise<unknown>
}) {
  const source = copyFromSessionId ? sessions.find((session) => session.id === copyFromSessionId) : undefined
  const [name, setName] = useState(source ? `${source.name} (copy)` : '')
  const [subtitle, setSubtitle] = useState(source?.subtitle ?? DEFAULT_SUBTITLE)
  const [reuse, setReuse] = useState(Boolean(source))
  const [reuseFromId, setReuseFromId] = useState<string>(source?.id ?? sessions[0]?.id ?? '')
  const [includeAll, setIncludeAll] = useState(true)
  const [activate, setActivate] = useState(false)
  const [pending, setPending] = useState(false)

  const canReuse = sessions.length > 0
  const reuseSource = sessions.find((session) => session.id === reuseFromId)
  const isValid = name.trim().length > 0 && (!reuse || Boolean(reuseSource))

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!isValid || pending) return
        setPending(true)
        await onCreate({
          name: name.trim(),
          subtitle: subtitle.trim(),
          activate,
          copyFromSessionId: reuse && reuseSource ? reuseSource.id : null,
          includeAllDivisions: !reuse && includeAll,
          includeAllCategories: !reuse && includeAll,
        })
        setPending(false)
      }}
    >
      <DialogHeader>
        <DialogTitle>{source ? 'Duplicate session' : 'Create session'}</DialogTitle>
        <DialogDescription>
          Sessions reuse divisions, people and categories from the library. Votes always start empty.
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
          <FieldLegend variant="label">Ballot setup</FieldLegend>
          <Field orientation="horizontal">
            <Checkbox
              id="session-reuse"
              checked={reuse}
              disabled={!canReuse}
              onCheckedChange={(checked) => setReuse(checked === true)}
            />
            <FieldContent>
              <FieldLabel htmlFor="session-reuse">Reuse setup from an existing session</FieldLabel>
              <FieldDescription>Copies its divisions, categories, order and enabled toggles.</FieldDescription>
            </FieldContent>
          </Field>
          {reuse && (
            <Field>
              <Select value={reuseFromId} onValueChange={setReuseFromId}>
                <SelectTrigger className="w-full" aria-label="Session to reuse">
                  <SelectValue placeholder="Pick a session" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sessions.map((session) => (
                      <SelectItem key={session.id} value={session.id}>
                        {session.name} · {pluralize(session.categoriesCount, 'category', 'categories')}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field orientation="horizontal" data-disabled={reuse || undefined}>
            <Checkbox
              id="session-include-all"
              checked={!reuse && includeAll}
              disabled={reuse}
              onCheckedChange={(checked) => setIncludeAll(checked === true)}
            />
            <FieldContent>
              <FieldLabel htmlFor="session-include-all">Include all divisions &amp; categories</FieldLabel>
              <FieldDescription>Attach the whole library now. You can fine-tune it afterwards.</FieldDescription>
            </FieldContent>
          </Field>
        </FieldSet>

        <Field orientation="horizontal">
          <Switch id="session-activate" checked={activate} onCheckedChange={setActivate} />
          <FieldContent>
            <FieldLabel htmlFor="session-activate">Set as active session</FieldLabel>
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
  session: Pick<AdminSessionSummary, 'name' | 'subtitle'>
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
  session: Pick<AdminSessionSummary, 'name' | 'subtitle'>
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
