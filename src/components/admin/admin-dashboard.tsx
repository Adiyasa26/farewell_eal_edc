import { Link } from '@tanstack/react-router'
import {
  AwardIcon,
  BarChart3Icon,
  Building2Icon,
  LayoutDashboardIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  UsersIcon,
  VoteIcon,
} from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AdminDashboardData } from '@/lib/app-types'
import { CategoriesTab } from './categories-tab'
import { DivisionsPeopleTab } from './divisions-people-tab'
import { OverviewTab } from './overview-tab'
import { ResultsTab } from './results-tab'

export function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const activeCategories = data.categories.filter((category) => category.isActive).length
  const kpis = [
    { label: 'Divisions', value: data.divisions.length, detail: 'Teams on the ballot', icon: Building2Icon },
    { label: 'People', value: data.people.length, detail: 'Nominees available', icon: UsersIcon },
    {
      label: 'Categories',
      value: data.categories.length,
      detail: `${activeCategories} active`,
      icon: AwardIcon,
    },
    {
      label: 'Submitted Ballots',
      value: data.totalSubmissions,
      detail: `of ${data.totalVoters} registered voters`,
      icon: VoteIcon,
    },
  ]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Admin</h1>
          <p className="text-muted-foreground">{data.settings.eventName}</p>
        </div>
        {data.adminOrg.name && (
          <Badge variant="secondary" className="gap-1.5 px-2.5 py-1 text-sm">
            <ShieldCheckIcon />
            {data.adminOrg.name}
          </Badge>
        )}
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-2 py-5">
            <CardHeader className="px-5">
              <CardDescription className="flex items-center justify-between gap-2">
                {kpi.label}
                <kpi.icon className="size-4" />
              </CardDescription>
              <CardTitle className="text-3xl font-semibold tabular-nums">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent className="px-5 text-xs text-muted-foreground">{kpi.detail}</CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="overview" className="gap-6">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="overview">
              <LayoutDashboardIcon />
              Overview &amp; Reveal
            </TabsTrigger>
            <TabsTrigger value="categories">
              <AwardIcon />
              Categories
            </TabsTrigger>
            <TabsTrigger value="people">
              <UsersIcon />
              Divisions &amp; People
            </TabsTrigger>
            <TabsTrigger value="results">
              <BarChart3Icon />
              Results &amp; Tie-Breakers
              {data.summary.pendingTiebreaksCount > 0 && (
                <Badge variant="destructive" className="ml-1 tabular-nums">
                  {data.summary.pendingTiebreaksCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="overview">
          <OverviewTab data={data} />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab categories={data.categories} />
        </TabsContent>
        <TabsContent value="people">
          <DivisionsPeopleTab divisions={data.divisions} people={data.people} />
        </TabsContent>
        <TabsContent value="results">
          <ResultsTab data={data} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function AccessDenied() {
  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md animate-in duration-500 fade-in">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ShieldXIcon className="size-6" />
          </div>
          <CardTitle className="text-xl">Admins only</CardTitle>
          <CardDescription className="text-balance">
            This area is for the awards organizers. If you should have access, ask an organizer to add your account to
            the admin organization in Clerk.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Button asChild>
            <Link to="/">Back to my ballot</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
