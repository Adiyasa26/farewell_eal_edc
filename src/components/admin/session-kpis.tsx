import { AwardIcon, Building2Icon, UsersIcon, VoteIcon } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { AdminSessionData } from '@/lib/app-types'
import { pluralize } from '@/lib/format'

/** Four headline numbers on the session Overview tab. */
export function SessionKpis({ data }: { data: AdminSessionData }) {
  const { session } = data
  const kpis = [
    {
      label: 'Categories',
      value: String(session.enabledCategoriesCount),
      detail: `on the ballot · ${session.categoriesCount} attached`,
      icon: AwardIcon,
    },
    {
      label: 'Nominee Group',
      value: session.nomineeGroupName ?? 'Not assigned',
      detail: pluralize(session.divisionsCount, 'division'),
      icon: Building2Icon,
      isText: true,
    },
    {
      label: 'Nominees',
      value: String(session.nomineesCount),
      detail: 'people in the group',
      icon: UsersIcon,
    },
    {
      label: 'Submitted Ballots',
      value: String(data.totalSubmissions),
      detail: `of ${pluralize(data.totalVoters, 'registered voter')}`,
      icon: VoteIcon,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {kpis.map((kpi) => (
        <Card key={kpi.label} className="min-w-0 gap-2 py-5">
          <CardHeader className="px-4 sm:px-5">
            <CardDescription className="flex items-center justify-between gap-2">
              <span className="truncate">{kpi.label}</span>
              <kpi.icon className="size-4 shrink-0" />
            </CardDescription>
            <CardTitle
              className={
                kpi.isText
                  ? 'truncate text-lg leading-9 font-semibold'
                  : 'text-3xl font-semibold tabular-nums'
              }
              title={kpi.isText ? kpi.value : undefined}
            >
              {kpi.value}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-xs text-muted-foreground sm:px-5">{kpi.detail}</CardContent>
        </Card>
      ))}
    </div>
  )
}
