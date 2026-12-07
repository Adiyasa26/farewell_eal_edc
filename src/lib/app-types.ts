import type { getAdminDashboardData } from '@/server/functions/admin'
import type {
  getAppBootstrap,
  getNominationFormData,
  getOnboardingDivisions,
  getPublicResults,
} from '@/server/functions/event'

/** Return types of the server functions, used as props across the UI. */
export type AppBootstrap = Awaited<ReturnType<typeof getAppBootstrap>>
export type OnboardingDivision = Awaited<ReturnType<typeof getOnboardingDivisions>>[number]
export type NominationFormData = Awaited<ReturnType<typeof getNominationFormData>>
export type NominationCategory = NominationFormData['categories'][number]
export type NominationDivision = NominationFormData['divisions'][number]
export type NominationPerson = NominationDivision['people'][number]
export type SubmittedNomination = NominationFormData['submittedNominations'][number]
export type PublicResults = Awaited<ReturnType<typeof getPublicResults>>
export type AdminDashboardData = Awaited<ReturnType<typeof getAdminDashboardData>>
export type AdminDivision = AdminDashboardData['divisions'][number]
export type AdminPerson = AdminDashboardData['people'][number]
export type AdminCategory = AdminDashboardData['categories'][number]
