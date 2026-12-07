import { auth, clerkClient } from '@clerk/tanstack-react-start/server'
import {
  getAdminClerkOrgIds,
  getClerkPublishableKey,
  getClerkSecretKey,
} from '@/lib/env'

export interface AuthContext {
  isSignedIn: boolean
  userId: string | null
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  isAdmin: boolean
  adminOrgId: string | null
  adminOrgName: string | null
  adminOrgSlug: string | null
}

export interface AuthenticatedContext extends AuthContext {
  isSignedIn: true
  userId: string
}

export interface AdminAuthContext extends AuthenticatedContext {
  isAdmin: true
}

const ANONYMOUS_AUTH_CONTEXT: AuthContext = {
  isSignedIn: false,
  userId: null,
  email: null,
  displayName: null,
  avatarUrl: null,
  isAdmin: false,
  adminOrgId: null,
  adminOrgName: null,
  adminOrgSlug: null,
}

function matchesAllowedOrg(
  allowed: string[],
  orgId: string | null | undefined,
  orgSlug: string | null | undefined,
): boolean {
  if (allowed.length === 0) return true
  const normalizedAllowed = new Set(allowed.map((item) => item.toLowerCase()))
  if (orgId && (allowed.includes(orgId) || normalizedAllowed.has(orgId.toLowerCase()))) {
    return true
  }
  if (orgSlug && normalizedAllowed.has(orgSlug.toLowerCase())) {
    return true
  }
  return false
}

export async function getAuthContext(): Promise<AuthContext> {
  if (!getClerkPublishableKey() || !getClerkSecretKey()) {
    return ANONYMOUS_AUTH_CONTEXT
  }

  let sessionAuth: Awaited<ReturnType<typeof auth>>
  try {
    sessionAuth = await auth()
  } catch {
    return ANONYMOUS_AUTH_CONTEXT
  }

  const userId = sessionAuth.userId ?? null
  if (!userId) {
    return ANONYMOUS_AUTH_CONTEXT
  }

  const client = clerkClient()

  let email: string | null = null
  let displayName: string | null = null
  let avatarUrl: string | null = null

  try {
    const user = await client.users.getUser(userId)
    const primaryEmail =
      user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
        ?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      null

    email = primaryEmail
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
    displayName = fullName || user.username || primaryEmail || userId
    avatarUrl = user.imageUrl ?? null
  } catch {
    displayName = userId
  }

  const allowedOrgIds = getAdminClerkOrgIds()
  const activeOrgId = sessionAuth.orgId ?? null
  const activeOrgSlug = sessionAuth.orgSlug ?? null

  let isAdmin = false
  let adminOrgId: string | null = null
  let adminOrgName: string | null = null
  let adminOrgSlug: string | null = null

  try {
    const membershipsResponse =
      await client.users.getOrganizationMembershipList({
        userId,
        limit: 100,
      })
    const memberships = membershipsResponse.data ?? []

    // Prefer active org if it qualifies
    if (activeOrgId) {
      const activeMembership = memberships.find(
        (m) => m.organization.id === activeOrgId,
      )
      const resolvedSlug = activeMembership?.organization.slug ?? activeOrgSlug
      if (matchesAllowedOrg(allowedOrgIds, activeOrgId, resolvedSlug)) {
        isAdmin = true
        adminOrgId = activeOrgId
        adminOrgName = activeMembership?.organization.name ?? resolvedSlug ?? activeOrgId
        adminOrgSlug = resolvedSlug ?? null
      }
    }

    // Fallback: inspect all org memberships (orgId can be null right after Google OAuth)
    if (!isAdmin) {
      const qualifying = memberships.find((m) =>
        matchesAllowedOrg(allowedOrgIds, m.organization.id, m.organization.slug),
      )
      if (qualifying) {
        isAdmin = true
        adminOrgId = qualifying.organization.id
        adminOrgName = qualifying.organization.name
        adminOrgSlug = qualifying.organization.slug ?? null
      }
    }
  } catch {
    // If membership lookup fails, still honor active session org claims if present
    if (
      activeOrgId &&
      matchesAllowedOrg(allowedOrgIds, activeOrgId, activeOrgSlug)
    ) {
      isAdmin = true
      adminOrgId = activeOrgId
      adminOrgName = activeOrgSlug ?? activeOrgId
      adminOrgSlug = activeOrgSlug
    }
  }

  return {
    isSignedIn: true,
    userId,
    email,
    displayName,
    avatarUrl,
    isAdmin,
    adminOrgId,
    adminOrgName,
    adminOrgSlug,
  }
}

export async function requireAuth(): Promise<AuthenticatedContext> {
  const ctx = await getAuthContext()
  if (!ctx.isSignedIn || !ctx.userId) {
    throw new Error('Authentication required. Please sign in to continue.')
  }
  return ctx as AuthenticatedContext
}

export async function requireAdmin(): Promise<AdminAuthContext> {
  const ctx = await requireAuth()
  if (!ctx.isAdmin) {
    throw new Error(
      'Admin access required. You must be a member of an authorized Clerk Organization.',
    )
  }
  return ctx as AdminAuthContext
}
