import type { NomineeGroupRow } from '@/db/schema'
import type {
  getAdminCategoriesLibraryData,
  getAdminNomineeGroupData,
  getAdminNomineeGroupsData,
  getAdminSessionData,
  getAdminSessionsHubData,
  getAdminShellData,
} from '@/server/functions/admin'
import type {
  getAppBootstrap,
  getNominationFormData,
  getOnboardingDivisions,
  getPublicResults,
} from '@/server/functions/event'

export type { NomineeGroupRow }

/** Return types of the server functions, used as props across the UI. */
export type AppBootstrap = Awaited<ReturnType<typeof getAppBootstrap>>
export type ActiveSession = NonNullable<AppBootstrap['activeSession']>
export type OnboardingDivision = Awaited<ReturnType<typeof getOnboardingDivisions>>[number]
export type NominationFormData = Awaited<ReturnType<typeof getNominationFormData>>
export type NominationCategory = NominationFormData['categories'][number]
export type NominationDivision = NominationFormData['divisions'][number]
export type NominationPerson = NominationDivision['people'][number]
export type SubmittedNomination = NominationFormData['submittedNominations'][number]
export type PublicResults = Awaited<ReturnType<typeof getPublicResults>>
export type OpenPublicResults = Extract<PublicResults, { status: 'open' }>

export type AdminShellData = Awaited<ReturnType<typeof getAdminShellData>>
export type AdminSessionsHubData = Awaited<ReturnType<typeof getAdminSessionsHubData>>
export type AdminSessionSummary = AdminSessionsHubData['sessions'][number]
export type AdminNomineeGroupsData = Awaited<ReturnType<typeof getAdminNomineeGroupsData>>
export type AdminNomineeGroupSummary = AdminNomineeGroupsData['groups'][number]
export type AdminNomineeGroupData = NonNullable<Awaited<ReturnType<typeof getAdminNomineeGroupData>>>
export type AdminNomineeGroupDivision = AdminNomineeGroupData['divisions'][number]
export type AdminNomineeGroupPerson = AdminNomineeGroupData['people'][number]
export type AdminCategoriesLibraryData = Awaited<ReturnType<typeof getAdminCategoriesLibraryData>>
export type AdminCategoryLibraryItem = AdminCategoriesLibraryData['categories'][number]
export type AdminSessionData = NonNullable<Awaited<ReturnType<typeof getAdminSessionData>>>
export type AdminSession = AdminSessionData['session']
export type AdminSessionCategory = AdminSessionData['sessionCategories'][number]
export type AdminLibraryCategory = AdminSessionData['libraryCategories'][number]
export type AdminDivision = AdminSessionData['divisions'][number]
export type AdminPerson = AdminSessionData['people'][number]
