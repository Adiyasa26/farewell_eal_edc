import { Link } from '@tanstack/react-router'
import { InboxIcon, ShieldCheckIcon, UsersIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { pluralize } from '@/lib/format'

/** Shown when a session has no votes yet; even admins cannot open empty results. */
export function ResultsNoResults({
  sessionId,
  eventName,
  eventSubtitle,
  totalSubmissions,
  totalCategories,
  isAdmin,
}: {
  sessionId: string
  eventName: string
  eventSubtitle: string
  totalSubmissions: number
  totalCategories: number
  isAdmin: boolean
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] w-full max-w-2xl items-center px-4 py-12">
      <Card className="w-full animate-in duration-500 fade-in slide-in-from-bottom-4">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <InboxIcon className="size-6" />
          </div>
          <Badge variant="outline" className="mx-auto">
            No results yet
          </Badge>
          <CardTitle className="mt-2 text-2xl tracking-tight text-balance sm:text-3xl">{eventName}</CardTitle>
          {eventSubtitle && <CardDescription className="text-base text-balance">{eventSubtitle}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-6 text-center">
          <p className="max-w-md text-balance text-muted-foreground">
            No nominations have been submitted for this session yet. Results are disabled — even admins cannot open or
            present results until at least one ballot is submitted.
          </p>
          <Separator />
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <UsersIcon className="size-4" />
              {pluralize(totalSubmissions, 'ballot')} submitted
            </span>
            <span>{pluralize(totalCategories, 'award category', 'award categories')}</span>
          </div>
        </CardContent>
        <CardFooter className="flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/">Back to my ballot</Link>
          </Button>
          {isAdmin && (
            <Button asChild>
              <Link to="/admin/sessions/$sessionId" params={{ sessionId }}>
                <ShieldCheckIcon data-icon="inline-start" />
                Open Admin
              </Link>
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}
