import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http'
import { getDatabaseUrl } from '@/lib/env'
import * as schema from './schema'

export type AppDatabase = NeonHttpDatabase<typeof schema>

let cachedUrl: string | null = null
let cachedSql: NeonQueryFunction<false, false> | null = null
let cachedDb: AppDatabase | null = null

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl())
}

export function getSqlClient(): NeonQueryFunction<false, false> {
  const url = getDatabaseUrl()
  if (!url) {
    throw new Error(
      'DATABASE_URL is not configured. Set DATABASE_URL in your environment to connect to Neon.',
    )
  }

  if (!cachedSql || cachedUrl !== url) {
    cachedUrl = url
    cachedSql = neon(url)
    cachedDb = drizzle(cachedSql, { schema })
  }

  return cachedSql
}

export function getDb(): AppDatabase {
  const url = getDatabaseUrl()
  if (!url) {
    throw new Error(
      'DATABASE_URL is not configured. Set DATABASE_URL in your environment to connect to Neon.',
    )
  }

  if (!cachedDb || cachedUrl !== url) {
    cachedUrl = url
    cachedSql = neon(url)
    cachedDb = drizzle(cachedSql, { schema })
  }

  return cachedDb
}

export { schema }
