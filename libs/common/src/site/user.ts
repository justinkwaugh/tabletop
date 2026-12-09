import * as Type from 'typebox'
import { DateType } from '../util/typebox.js'
import { Color } from '../game/model/colors.js'
import { MILLISECONDS_PER_DAY } from './siteStats.js'

export enum Role {
    User = 'user',
    Developer = 'developer',
    Admin = 'admin',
    BetaTester = 'betatester',
    AlphaTester = 'alphatester'
}

export enum UserStatus {
    Active = 'active',
    Inactive = 'inactive',
    Deleted = 'deleted',
    Incomplete = 'incomplete'
}

export enum ExternalAuthService {
    Google = 'google',
    Apple = 'apple',
    Discord = 'discord'
}

export function externalIdsByService(
    user: Pick<User, 'externalIds'> | undefined
): Map<string, string> {
    return new Map(user?.externalIds.map((id) => [externalIdService(id), id]) ?? [])
}

function externalIdService(externalId: string): string {
    return externalId.split(':', 2)[0]
}

export const REMINDER_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type ReminderDay = (typeof REMINDER_DAYS)[number]

const ReminderDayHours = Type.Array(Type.Integer({ minimum: 0, maximum: 23 }), {
    uniqueItems: true
})

export type ReminderHours = Type.Static<typeof ReminderHours>
export const ReminderHours = Type.Object({
    mon: ReminderDayHours,
    tue: ReminderDayHours,
    wed: ReminderDayHours,
    thu: ReminderDayHours,
    fri: ReminderDayHours,
    sat: ReminderDayHours,
    sun: ReminderDayHours
})

export function weekReminderHours(weekday: number[], weekend: number[] = weekday): ReminderHours {
    return {
        mon: weekday,
        tue: weekday,
        wed: weekday,
        thu: weekday,
        fri: weekday,
        sat: weekend,
        sun: weekend
    }
}

export type TurnReminderRepeat = Type.Static<typeof TurnReminderRepeat>
export const TurnReminderRepeat = Type.Union([
    Type.Literal('twiceDaily'),
    Type.Literal('daily'),
    Type.Literal('none')
])

export type TurnReminderChoices = Type.Static<typeof TurnReminderChoices>
export const TurnReminderChoices = Type.Object({
    afterOneHour: Type.Boolean(),
    afterFiveHours: Type.Boolean(),
    afterThirteenHours: Type.Boolean(),
    repeat: TurnReminderRepeat
})

export type TurnReminderFollowUp = Exclude<keyof TurnReminderChoices, 'repeat'>

export const DEFAULT_TURN_REMINDER_CHOICES: TurnReminderChoices = {
    afterOneHour: true,
    afterFiveHours: true,
    afterThirteenHours: true,
    repeat: 'twiceDaily'
}

export type LocaleTag = Type.Static<typeof LocaleTag>
export const LocaleTag = Type.String({ pattern: '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' })

export type UserPreferences = Type.Static<typeof UserPreferences>
export const UserPreferences = Type.Object({
    preventWebNotificationPrompt: Type.Boolean(),
    preferredColorsEnabled: Type.Boolean(),
    preferredColors: Type.Array(Type.Enum(Color)),
    colorBlindPalette: Type.Optional(Type.Boolean()),
    bgStatsEnabled: Type.Optional(Type.Boolean()),
    reminderHours: Type.Optional(ReminderHours),
    turnReminders: Type.Optional(TurnReminderChoices),
    gameAndCompetitionEmails: Type.Optional(Type.Boolean()),
    locale: Type.Optional(LocaleTag),
    shareTimeDifference: Type.Optional(Type.Boolean()),
    overlayScrollbars: Type.Optional(Type.Boolean())
})

export function turnReminderChoices(preferences: UserPreferences | undefined): TurnReminderChoices {
    return preferences?.turnReminders ?? DEFAULT_TURN_REMINDER_CHOICES
}

export function wantsGameAndCompetitionEmails(preferences: UserPreferences | undefined): boolean {
    return preferences?.gameAndCompetitionEmails !== false
}

export function wantsOverlayScrollbars(preferences: UserPreferences | undefined): boolean {
    return preferences?.overlayScrollbars !== false
}

export type User = Type.Static<typeof User>
export const User = Type.Object({
    id: Type.String(),
    status: Type.Enum(UserStatus),
    deleted: Type.Optional(Type.Boolean()),
    deletedAt: Type.Optional(DateType()),
    username: Type.Optional(Type.String()),
    hasPassword: Type.Optional(Type.Boolean()),
    email: Type.Optional(Type.String()),
    emailVerified: Type.Optional(Type.Boolean()),
    sms: Type.Optional(Type.String()),
    timeZone: Type.Optional(Type.String()),
    seenLocale: Type.Optional(LocaleTag),
    roles: Type.Array(Type.Enum(Role)),
    externalIds: Type.Array(Type.String()),
    preferences: Type.Optional(UserPreferences),
    createdAt: Type.Optional(DateType()),
    updatedAt: Type.Optional(DateType()),
    // Accounts activated before this field existed lack it until their next update
    activatedAt: Type.Optional(DateType()),
    ageConfirmedAt: Type.Optional(DateType()),
    sessionGeneration: Type.Optional(Type.Integer({ minimum: 0 }))
})

export function receivesGameAndCompetitionEmail<T extends Pick<User, 'email' | 'preferences'>>(
    user: T
): user is T & { email: string } {
    return Boolean(user.email) && wantsGameAndCompetitionEmails(user.preferences)
}

export function receivesGameEmail<T extends Pick<User, 'status' | 'email' | 'preferences'>>(
    user: T
): user is T & { email: string } {
    return canHoldAuthenticatedSession(user) && receivesGameAndCompetitionEmail(user)
}

export type UserCreateRequest = Type.Static<typeof UserCreateRequest>
export const UserCreateRequest = Type.Evaluate(
    Type.Intersect(
        [
            Type.Required(Type.Pick(User, ['username', 'email'])),
            Type.Object({
                password: Type.String(),
                ageConfirmed: Type.Optional(Type.Literal(true)),
                seenLocale: Type.Optional(LocaleTag)
            })
        ],
        { additionalProperties: false }
    )
)

export type UserUpdateRequest = Type.Static<typeof UserUpdateRequest>
export const UserUpdateRequest = Type.Evaluate(
    Type.Intersect(
        [
            Type.Pick(User, ['username', 'email']),
            Type.Object({
                password: Type.Optional(Type.String()),
                ageConfirmed: Type.Optional(Type.Literal(true))
            })
        ],
        { additionalProperties: false }
    )
)

export const ABANDONED_SIGN_UP_DAYS = 3

// A sign-up never finished within ABANDONED_SIGN_UP_DAYS is deleted. An Account that was ever Active
// is not a sign-up, even if it is Incomplete again.
export function isAbandonedSignUp(
    user: Pick<User, 'status' | 'createdAt' | 'activatedAt'>,
    now: Date
): boolean {
    return (
        user.status === UserStatus.Incomplete &&
        !user.activatedAt &&
        user.createdAt instanceof Date &&
        now.getTime() - user.createdAt.getTime() >= ABANDONED_SIGN_UP_DAYS * MILLISECONDS_PER_DAY
    )
}

// Deleted Accounts appear as "Deleted player N", so no live Account may pose as one.
export function isReservedUsername(username: string): boolean {
    return username
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .includes('deleted')
}

// Password sign-in also accepts an Email Address, so no newly chosen Username may contain "@".
export function isEmailLikeUsername(username: string): boolean {
    return username.includes('@')
}

export function deletedAccountRecord(
    existing: Pick<User, 'id' | 'sessionGeneration' | 'createdAt' | 'activatedAt'>,
    now: Date
): User & Required<Pick<User, 'updatedAt' | 'deletedAt'>> {
    return {
        id: existing.id,
        status: UserStatus.Deleted,
        deleted: true,
        deletedAt: now,
        roles: [],
        externalIds: [],
        sessionGeneration: nextSessionGeneration(existing),
        updatedAt: now,
        ...(existing.createdAt ? { createdAt: existing.createdAt } : {}),
        ...(existing.activatedAt ? { activatedAt: existing.activatedAt } : {})
    }
}

export function sessionGenerationOf(user: Pick<User, 'sessionGeneration'>): number {
    return user.sessionGeneration ?? 0
}

export function nextSessionGeneration(user: Pick<User, 'sessionGeneration'>): number {
    return sessionGenerationOf(user) + 1
}

export function isActiveNamedAccount(user: User | undefined): user is User & { username: string } {
    return user?.status === UserStatus.Active && !!user.username
}

export function canHoldAuthenticatedSession(user: Pick<User, 'status'>): boolean {
    return user.status === UserStatus.Active || user.status === UserStatus.Incomplete
}

export function accountStatusAfterCompletionCheck(
    status: UserStatus,
    satisfiesCompletion: boolean
): UserStatus {
    if (status !== UserStatus.Incomplete && status !== UserStatus.Active) {
        return status
    }
    return satisfiesCompletion ? UserStatus.Active : UserStatus.Incomplete
}

export function hasBetaAccess(roles: readonly Role[]): boolean {
    return [Role.Admin, Role.Developer, Role.BetaTester].some((role) => roles.includes(role))
}

export const ADMIN_ASSIGNABLE_ROLES = [Role.AlphaTester, Role.BetaTester, Role.Developer] as const
export type AdminAssignableRole = (typeof ADMIN_ASSIGNABLE_ROLES)[number]

export function isAdminAssignableRole(role: Role): role is AdminAssignableRole {
    return ADMIN_ASSIGNABLE_ROLES.some((assignable) => assignable === role)
}

export function withAssignedRoles(
    existingRoles: readonly Role[],
    assignedRoles: readonly AdminAssignableRole[]
): Role[] {
    const retained = existingRoles.filter((role) => !isAdminAssignableRole(role))
    const assigned = ADMIN_ASSIGNABLE_ROLES.filter((role) => assignedRoles.includes(role))
    return [...retained, ...assigned]
}
