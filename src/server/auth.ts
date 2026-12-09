import { auth, clerkClient } from '@clerk/tanstack-react-start/server'
import {
  getAdminClerkOrgIds,
  getClerkPublishableKey,
  getClerkSecretKey,
} from '@/lib/env'
import { TtlCache } from '@/lib/ttl-cache'

export const AUTH_CACHE_TTL_MS = 60_000
const AUTH_CACHE_MAX_ENTRIES = 500

export interface AuthContextOptions {
  /** Fetch Clerk user profile (email, displayName, avatarUrl). Default: true. */
  includeProfile?: boolean
  /** Resolve Clerk Organization admin status. Default: true. */
  includeAdmin?: boolean
}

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

interface CachedProfile {
  email: string | null
  displayName: string | null
  avatarUrl: string | null
}

interface CachedAdminStatus {
  isAdmin: boolean
  adminOrgId: string | null
  adminOrgName: string | null
  adminOrgSlug: string | null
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

const EMPTY_PROFILE: CachedProfile = {
  email: null,
  displayName: null,
  avatarUrl: null,
}

const EMPTY_ADMIN_STATUS: CachedAdminStatus = {
  isAdmin: false,
  adminOrgId: null,
  adminOrgName: null,
  adminOrgSlug: null,
}

const profileCache = new TtlCache<string, CachedProfile>({
  ttlMs: AUTH_CACHE_TTL_MS,
  maxEntries: AUTH_CACHE_MAX_ENTRIES,
})

const membershipCache = new TtlCache<string, CachedAdminStatus>({
  ttlMs: AUTH_CACHE_TTL_MS,
  maxEntries: AUTH_CACHE_MAX_ENTRIES,
})

export function clearAuthCache(): void {
  profileCache.clear()
  membershipCache.clear()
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

async function fetchUserProfile(
  client: ReturnType<typeof clerkClient>,
  userId: string,
): Promise<CachedProfile> {
  try {
    const user = await client.users.getUser(userId)
    const primaryEmail =
      user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
        ?.emailAddress ??
      user.emailAddresses[0]?.emailAddress ??
      null

    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
    const profile: CachedProfile = {
      email: primaryEmail,
      displayName: fullName || user.username || primaryEmail || userId,
      avatarUrl: user.imageUrl ?? null,
    }
    profileCache.set(userId, profile)
    return profile
  } catch {
    // Do not cache transient Clerk lookup errors so the next call retries.
    return {
      email: null,
      displayName: userId,
      avatarUrl: null,
    }
  }
}

async function fetchAdminMembership(
  client: ReturnType<typeof clerkClient>,
  userId: string,
  activeOrgId: string | null,
  activeOrgSlug: string | null,
  allowedOrgIds: string[],
  cacheKey: string,
): Promise<CachedAdminStatus> {
  try {
    const membershipsResponse =
      await client.users.getOrganizationMembershipList({
        userId,
        limit: 100,
      })
    const memberships = membershipsResponse.data ?? []

    let status: CachedAdminStatus = EMPTY_ADMIN_STATUS

    // Prefer active org if it qualifies
    if (activeOrgId) {
      const activeMembership = memberships.find(
        (m) => m.organization.id === activeOrgId,
      )
      const resolvedSlug = activeMembership?.organization.slug ?? activeOrgSlug
      if (matchesAllowedOrg(allowedOrgIds, activeOrgId, resolvedSlug)) {
        status = {
          isAdmin: true,
          adminOrgId: activeOrgId,
          adminOrgName: activeMembership?.organization.name ?? resolvedSlug ?? activeOrgId,
          adminOrgSlug: resolvedSlug ?? null,
        }
      }
    }

    // Fallback: inspect all org memberships (orgId can be null right after Google OAuth)
    if (!status.isAdmin) {
      const qualifying = memberships.find((m) =>
        matchesAllowedOrg(allowedOrgIds, m.organization.id, m.organization.slug),
      )
      if (qualifying) {
        status = {
          isAdmin: true,
          adminOrgId: qualifying.organization.id,
          adminOrgName: qualifying.organization.name,
          adminOrgSlug: qualifying.organization.slug ?? null,
        }
      }
    }

    membershipCache.set(cacheKey, status)
    return status
  } catch {
    // Do not cache transient Clerk lookup errors; still honor verified JWT org claims.
    if (
      activeOrgId &&
      matchesAllowedOrg(allowedOrgIds, activeOrgId, activeOrgSlug)
    ) {
      return {
        isAdmin: true,
        adminOrgId: activeOrgId,
        adminOrgName: activeOrgSlug ?? activeOrgId,
        adminOrgSlug: activeOrgSlug,
      }
    }
    return EMPTY_ADMIN_STATUS
  }
}

export async function getAuthContext(
  options?: AuthContextOptions,
): Promise<AuthContext> {
  if (!getClerkPublishableKey() || !getClerkSecretKey()) {
    return ANONYMOUS_AUTH_CONTEXT
  }

  // Always verify the Clerk JWT locally on every request.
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

  const includeProfile = options?.includeProfile ?? true
  const includeAdmin = options?.includeAdmin ?? true

  const allowedOrgIds = getAdminClerkOrgIds()
  const activeOrgId = sessionAuth.orgId ?? null
  const activeOrgSlug = sessionAuth.orgSlug ?? null
  const membershipCacheKey = `${userId}:${activeOrgId ?? ''}:${allowedOrgIds.join(',')}`

  const cachedProfile = includeProfile ? profileCache.get(userId) : undefined
  const cachedMembership = includeAdmin
    ? membershipCache.get(membershipCacheKey)
    : undefined

  // Fast-path: verified JWT already proves membership in an allowed admin org.
  const canFastPathAdmin =
    includeAdmin &&
    !includeProfile &&
    !cachedMembership &&
    activeOrgId !== null &&
    matchesAllowedOrg(allowedOrgIds, activeOrgId, activeOrgSlug)

  const needProfileFetch = includeProfile && !cachedProfile
  const needMembershipFetch =
    includeAdmin && !cachedMembership && !canFastPathAdmin

  let fetchedProfile: CachedProfile | null = null
  let fetchedMembership: CachedAdminStatus | null = null

  if (needProfileFetch || needMembershipFetch) {
    const client = clerkClient()
    ;[fetchedProfile, fetchedMembership] = await Promise.all([
      needProfileFetch ? fetchUserProfile(client, userId) : Promise.resolve(null),
      needMembershipFetch
        ? fetchAdminMembership(
            client,
            userId,
            activeOrgId,
            activeOrgSlug,
            allowedOrgIds,
            membershipCacheKey,
          )
        : Promise.resolve(null),
    ])
  }

  const profile = includeProfile
    ? (cachedProfile ?? fetchedProfile ?? EMPTY_PROFILE)
    : EMPTY_PROFILE

  const adminStatus: CachedAdminStatus = !includeAdmin
    ? EMPTY_ADMIN_STATUS
    : cachedMembership
      ? cachedMembership
      : canFastPathAdmin
        ? {
            isAdmin: true,
            adminOrgId: activeOrgId,
            adminOrgName: activeOrgSlug ?? activeOrgId,
            adminOrgSlug: activeOrgSlug,
          }
        : (fetchedMembership ?? EMPTY_ADMIN_STATUS)

  return {
    isSignedIn: true,
    userId,
    email: profile.email,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    isAdmin: adminStatus.isAdmin,
    adminOrgId: adminStatus.adminOrgId,
    adminOrgName: adminStatus.adminOrgName,
    adminOrgSlug: adminStatus.adminOrgSlug,
  }
}

export async function requireAuth(
  options?: AuthContextOptions,
): Promise<AuthenticatedContext> {
  const ctx = await getAuthContext(options)
  if (!ctx.isSignedIn || !ctx.userId) {
    throw new Error('Authentication required. Please sign in to continue.')
  }
  return ctx as AuthenticatedContext
}

export async function requireAdmin(
  options?: AuthContextOptions,
): Promise<AdminAuthContext> {
  const ctx = await requireAuth({ ...options, includeAdmin: true })
  if (!ctx.isAdmin) {
    throw new Error(
      'Admin access required. You must be a member of an authorized Clerk Organization.',
    )
  }
  return ctx as AdminAuthContext
}
