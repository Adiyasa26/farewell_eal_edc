import { Link } from '@tanstack/react-router'
import { MonitorPlayIcon, UsersIcon } from 'lucide-react'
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

/** Shown to voters when a session's results are presented live by the organizers. */
export function ResultsBigScreenNotice({
  eventName,
  eventSubtitle,
  totalSubmissions,
  totalCategories,
}: {
  eventName: string
  eventSubtitle: string
  totalSubmissions: number
  totalCategories: number
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] w-full max-w-2xl items-center px-4 py-12">
      <Card className="w-full animate-in duration-500 fade-in slide-in-from-bottom-4">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MonitorPlayIcon className="size-6" />
          </div>
          <Badge variant="outline" className="mx-auto">
            Presented live
          </Badge>
          <CardTitle className="mt-2 text-2xl tracking-tight text-balance sm:text-3xl">{eventName}</CardTitle>
          {eventSubtitle && <CardDescription className="text-base text-balance">{eventSubtitle}</CardDescription>}
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-6 text-center">
          <p className="max-w-md text-balance text-muted-foreground">
            The winners for this session are being revealed live on the big screen by the organizers. Eyes on the
            stage!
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
        <CardFooter className="justify-center">
          <Button asChild variant="outline">
            <Link to="/">Back to my ballot</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
