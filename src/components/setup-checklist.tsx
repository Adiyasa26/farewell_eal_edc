import { CircleCheckIcon, CircleDashedIcon, SettingsIcon, TerminalIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import type { EnvConfigStatus } from '@/lib/env'
import { cn } from '@/lib/utils'

interface ChecklistItem {
  name: string
  description: string
  status: 'done' | 'missing' | 'optional'
}

const SETUP_COMMANDS: Array<{ command: string; description: string }> = [
  { command: 'cp .env.example .env', description: 'Create your local env file, then fill in the keys above.' },
  { command: 'bun run db:push', description: 'Create the database tables in Neon.' },
  { command: 'bun run db:seed', description: 'Add sample divisions, people and award categories.' },
  { command: 'bun run dev', description: 'Restart the dev server so the new variables load.' },
]

export function SetupChecklist({
  envStatus,
  className,
}: {
  envStatus: EnvConfigStatus | null
  className?: string
}) {
  const items: ChecklistItem[] = [
    {
      name: 'DATABASE_URL',
      description: 'Neon PostgreSQL connection string.',
      status: envStatus?.hasDatabaseUrl ? 'done' : 'missing',
    },
    {
      name: 'VITE_CLERK_PUBLISHABLE_KEY',
      description: 'Clerk publishable key (Dashboard → API Keys).',
      status: envStatus?.hasClerkPublishableKey ? 'done' : 'missing',
    },
    {
      name: 'CLERK_SECRET_KEY',
      description: 'Clerk secret key, kept on the server only.',
      status: envStatus?.hasClerkSecretKey ? 'done' : 'missing',
    },
    {
      name: 'ADMIN_CLERK_ORG_IDS',
      description:
        'Comma-separated Clerk Organization IDs or slugs allowed into the admin panel. Leave empty to allow members of any organization.',
      status: 'optional',
    },
  ]

  const missingCount = items.filter((item) => item.status === 'missing').length

  return (
    <div className={cn('mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12 sm:py-20', className)}>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <SettingsIcon className="size-5" />
            <span className="text-sm font-semibold tracking-wide uppercase">Setup required</span>
          </div>
          <CardTitle className="text-2xl">Finish configuring the awards app</CardTitle>
          <CardDescription>
            {missingCount > 0
              ? `${missingCount} required environment ${missingCount === 1 ? 'variable is' : 'variables are'} missing. Voting stays disabled until they are set.`
              : 'All required variables are set. Restart the server if this page is still showing.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <ul className="flex flex-col gap-4">
            {items.map((item) => (
              <li key={item.name} className="flex items-start gap-3">
                {item.status === 'done' ? (
                  <CircleCheckIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                ) : (
                  <CircleDashedIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">{item.name}</code>
                    {item.status === 'done' && <Badge variant="secondary">Set</Badge>}
                    {item.status === 'missing' && <Badge variant="destructive">Missing</Badge>}
                    {item.status === 'optional' && <Badge variant="outline">Optional</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{item.description}</p>
                </div>
              </li>
            ))}
          </ul>

          <Separator />

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <TerminalIcon className="size-4 text-muted-foreground" />
              Then run
            </div>
            <ol className="flex flex-col gap-3">
              {SETUP_COMMANDS.map((step, index) => (
                <li key={step.command} className="flex items-start gap-3 text-sm">
                  <span className="mt-0.5 w-4 shrink-0 text-right text-muted-foreground tabular-nums">{index + 1}.</span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <code className="w-fit rounded bg-muted px-1.5 py-0.5 font-mono">{step.command}</code>
                    <span className="text-muted-foreground">{step.description}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </CardContent>
        <CardFooter>
          <Alert>
            <AlertTitle>Google sign-in</AlertTitle>
            <AlertDescription>
              Enable Google as the only social connection in Clerk (User &amp; Authentication → SSO connections).
              Admins are members of the Clerk Organization listed in ADMIN_CLERK_ORG_IDS; add them from the Clerk
              Dashboard.
            </AlertDescription>
          </Alert>
        </CardFooter>
      </Card>
    </div>
  )
}
