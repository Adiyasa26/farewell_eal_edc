export interface EnvConfigStatus {
  hasDatabaseUrl: boolean
  hasClerkPublishableKey: boolean
  hasClerkSecretKey: boolean
  isFullyConfigured: boolean
}

function readServerEnv(name: string): string | undefined {
  if (typeof process !== 'undefined' && process.env) {
    const value = process.env[name]
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }
  return undefined
}

function readVitePublishableKey(): string | undefined {
  // Vite only supports static `import.meta.env.VITE_*` access (dynamic
  // lookups throw in the SSR module runner). The try/catch covers runtimes
  // without `import.meta.env`, such as drizzle-kit.
  try {
    const value: unknown = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  } catch {
    // Not running under Vite.
  }
  return undefined
}

export function getClerkPublishableKey(): string | undefined {
  return (
    readVitePublishableKey() ??
    readServerEnv('VITE_CLERK_PUBLISHABLE_KEY') ??
    readServerEnv('CLERK_PUBLISHABLE_KEY')
  )
}

export function getClerkSecretKey(): string | undefined {
  return readServerEnv('CLERK_SECRET_KEY')
}

export function getDatabaseUrl(): string | undefined {
  return readServerEnv('DATABASE_URL')
}

export function getAdminClerkOrgIds(): string[] {
  const raw = readServerEnv('ADMIN_CLERK_ORG_IDS')
  if (!raw) return []
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

export function getEnvConfigStatus(): EnvConfigStatus {
  const hasDatabaseUrl = Boolean(getDatabaseUrl())
  const hasClerkPublishableKey = Boolean(getClerkPublishableKey())
  const hasClerkSecretKey = Boolean(getClerkSecretKey())

  return {
    hasDatabaseUrl,
    hasClerkPublishableKey,
    hasClerkSecretKey,
    isFullyConfigured:
      hasDatabaseUrl && hasClerkPublishableKey && hasClerkSecretKey,
  }
}
