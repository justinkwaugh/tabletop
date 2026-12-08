import { UserStore, type PasswordLogin } from '../persistence/stores/userStore.js'
import {
    type AdminAssignableRole,
    assertExists,
    canHoldAuthenticatedSession,
    ExternalAuthService,
    normalizeEmailAddress,
    type PendingEmailChange,
    remove,
    Role,
    sessionGenerationOf,
    User,
    UserPreferences,
    type LocaleTag,
    UserStatus,
    withAssignedRoles,
    isEmailLikeUsername,
    isReservedUsername
} from '@tabletop/common'
import { TaskService, type AccountChangeNotice } from '../tasks/taskService.js'
import {
    AccountModerationError,
    EmailChangeError,
    EmailVerificationError,
    InvalidPasswordError,
    InvalidTimeZoneError,
    UsernameNotAllowedError
} from './errors.js'
import { isOffensiveUsername } from '../moderation/offensiveLanguage.js'
import { requireSessionEligibleAccount } from './accountEligibility.js'
import {
    AccountChangeType,
    recipientLanguage,
    type RecipientLanguage
} from '../email/emailService.js'
import { nanoid } from 'nanoid'
import { TokenService, TokenType } from '../tokens/tokenService.js'
import {
    type AuthenticationChallengeClaim,
    type EmailChangeClaim,
    formatSetPasswordChallenge,
    InvalidChallengeError,
    type IssuedChallenge
} from '../tokens/authenticationChallenge.js'
import type { StoredUser } from '../persistence/model/storedUser.js'
import { UpdateValidationResult } from '../persistence/stores/validator.js'
import { AlreadyExistsError, InvalidIdError, NotFoundError } from '../persistence/stores/errors.js'
import { isValidStorageId } from '../persistence/stores/storageId.js'
import {
    isSessionLiveForAccount,
    type AuthenticatedSession
} from '../sessions/authenticatedSession.js'
import { SessionNotLiveError } from '../sessions/sessionService.js'
import {
    hasRecentAuthentication,
    RecentAuthenticationRequiredError
} from '../sessions/recentAuthentication.js'
import uFuzzy from '@leeoniya/ufuzzy'
import { Value } from 'typebox/value'

const LISTED_USERNAMES_LIFETIME_MS = 5 * 60 * 1000

export class UserService {
    private readonly uFuzzy: uFuzzy
    private listedUsernamesLoadedAt?: number
    private listedUsernames: string[] = []

    constructor(
        private readonly userStore: UserStore,
        private readonly tokenService: TokenService,
        private readonly taskService: TaskService
    ) {
        const cmp = new Intl.Collator('en').compare
        const typeAheadSort = (info: uFuzzy.Info, haystack: string[]) => {
            const {
                idx,
                start,
                terms,
                interLft1,
                interLft2,
                interRgt1,
                interRgt2,
                interIns,
                intraIns
            } = info

            return idx
                .map((v, i) => i)
                .sort(
                    (ia, ib) =>
                        // least char intra-fuzz (most contiguous)
                        intraIns[ia] - intraIns[ib] ||
                        // earliest start of match
                        start[ia] - start[ib] ||
                        // shortest match first
                        haystack[idx[ia]].length - haystack[idx[ib]].length ||
                        // most prefix/suffix bounds, boosted by full term matches
                        terms[ib] +
                            interLft2[ib] +
                            0.5 * interLft1[ib] +
                            interRgt2[ib] +
                            0.5 * interRgt1[ib] -
                            (terms[ia] +
                                interLft2[ia] +
                                0.5 * interLft1[ia] +
                                interRgt2[ia] +
                                0.5 * interRgt1[ia]) ||
                        // highest density of match (least span)
                        //	span[ia] - span[ib] ||
                        // highest density of match (least term inter-fuzz)
                        interIns[ia] - interIns[ib] ||
                        // alphabetic
                        cmp(haystack[idx[ia]], haystack[idx[ib]])
                )
        }

        this.uFuzzy = new uFuzzy({ sort: typeAheadSort })
    }

    async getUser(userId: string): Promise<User | undefined> {
        return this.userStore.findById(userId)
    }

    async getUsers(userIds: string[]): Promise<(User | undefined)[]> {
        return this.userStore.findByIds(userIds)
    }

    async getUserByEmail(userId: string): Promise<User | undefined> {
        return this.userStore.findByEmail(userId)
    }

    async getUserByUsername(username: string): Promise<User | undefined> {
        return this.userStore.findByUsername(username)
    }

    async getUserByExternalId(
        externalId: string,
        service: ExternalAuthService
    ): Promise<User | undefined> {
        return this.userStore.findByExternalId(externalId, service)
    }

    async findPasswordLogin(login: string): Promise<PasswordLogin> {
        return this.userStore.findPasswordLogin(login)
    }

    async findPasswordLoginById(userId: string): Promise<PasswordLogin> {
        return this.userStore.findPasswordLoginById(userId)
    }

    async createUser(
        user: User,
        password: string,
        options: { confirmAge?: boolean } = {}
    ): Promise<User> {
        const cleanPassword = password.trim()
        if (cleanPassword.length < 12) {
            throw new InvalidPasswordError()
        }
        if (user.username && this.isDisallowedUsername(user.username)) {
            throw new UsernameNotAllowedError()
        }

        const createdUser = await this.userStore.createUser(user, cleanPassword, options)

        if (createdUser.email && !createdUser.emailVerified) {
            await this.sendVerificationEmail(createdUser)
        }
        this.addListedUsernameIfActive(createdUser)
        return createdUser
    }

    async updateUserPreferences(userId: string, preferences: UserPreferences): Promise<User> {
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            fields: { preferences }
        })
        return updatedUser
    }

    async updateUserTimeZone(
        userId: string,
        timeZone: string,
        { onlyIfUnset = false }: { onlyIfUnset?: boolean } = {}
    ): Promise<User> {
        if (!this.isKnownTimeZone(timeZone)) {
            throw new InvalidTimeZoneError(timeZone)
        }
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            fields: { timeZone },
            validator: (existingUser) =>
                onlyIfUnset && existingUser.timeZone
                    ? UpdateValidationResult.Cancel
                    : UpdateValidationResult.Proceed
        })
        return updatedUser
    }

    async updateUserSeenLocale(userId: string, seenLocale: LocaleTag): Promise<User> {
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            fields: { seenLocale },
            validator: (existingUser) =>
                existingUser.seenLocale === seenLocale
                    ? UpdateValidationResult.Cancel
                    : UpdateValidationResult.Proceed
        })
        return updatedUser
    }

    private isKnownTimeZone(timeZone: string): boolean {
        try {
            new Intl.DateTimeFormat('en-US', { timeZone })
            return true
        } catch {
            return false
        }
    }

    async updateUser(
        session: AuthenticatedSession,
        fields: Partial<User>,
        password?: string,
        { confirmAge = false }: { confirmAge?: boolean } = {}
    ): Promise<User> {
        const userId = session.userId
        const [updatedUser, updatedFields, originalUser] = await this.userStore.updateUser({
            userId,
            fields,
            password,
            confirmAge,
            validator: (existingUser, fieldsToUpdate) => {
                const changesEmail = Boolean(
                    fieldsToUpdate.email && fieldsToUpdate.email !== existingUser.email
                )
                this.requireAuthenticatedSession(session, existingUser, {
                    requireRecentAuthentication:
                        Boolean(fieldsToUpdate.passwordHash) || changesEmail
                })
                if (changesEmail && existingUser.emailVerified) {
                    throw new EmailChangeError(
                        'Verify the new email address from your profile before changing it. Please reload the page.'
                    )
                }
                if (
                    fieldsToUpdate.username &&
                    fieldsToUpdate.username.toLowerCase() !==
                        existingUser.username?.toLowerCase() &&
                    this.isDisallowedUsername(fieldsToUpdate.username)
                ) {
                    throw new UsernameNotAllowedError()
                }
                return UpdateValidationResult.Proceed
            }
        })

        const updateTimestamp = updatedUser.updatedAt ?? new Date()
        if (updatedFields.includes('email') && updatedUser.email) {
            await this.sendVerificationEmail(updatedUser)
            if (originalUser.email) {
                await this.notifyAccountChange(updatedUser, {
                    email: originalUser.email,
                    changeType: AccountChangeType.Email,
                    timestamp: updateTimestamp
                })
            }
        }
        if (updatedFields.includes('password') && originalUser.email) {
            await this.notifyAccountChange(updatedUser, {
                email: originalUser.email,
                changeType: AccountChangeType.Password,
                timestamp: updateTimestamp
            })
        }

        if (updatedFields.includes('username')) {
            this.removeListedUsername(originalUser.username)
        }
        this.addListedUsernameIfActive(updatedUser)

        return updatedUser
    }

    async requestEmailChange(
        session: AuthenticatedSession,
        email: string
    ): Promise<PendingEmailChange> {
        const user = await this.getUser(session.userId)
        if (!user) throw new SessionNotLiveError()
        this.requireAuthenticatedSession(session, user, { requireRecentAuthentication: true })
        if (!user.email || !user.emailVerified) {
            throw new EmailChangeError('Complete verification of your current email address first.')
        }
        const newEmail = normalizeEmailAddress(email)
        if (!isValidStorageId(newEmail)) {
            throw new InvalidIdError({ type: 'email', id: newEmail })
        }
        if (newEmail === user.email) {
            throw new EmailChangeError('Enter a different email address.')
        }
        if (await this.userStore.findByEmail(newEmail)) {
            throw new AlreadyExistsError({ type: 'User', id: user.id, field: 'email' })
        }
        const issued = await this.tokenService.issueChallenge(this.emailChangeClaim(user, newEmail))
        await this.taskService.sendEmailChangeVerificationEmail({
            userId: user.id,
            token: issued.secret,
            email: newEmail
        })
        await this.notifyAccountChange(user, {
            email: user.email,
            changeType: AccountChangeType.EmailChangeRequested,
            timestamp: new Date()
        })
        return { email: newEmail, expiresAt: issued.expiresAt }
    }

    async pendingEmailChange(user: User): Promise<PendingEmailChange | undefined> {
        const pending = await this.tokenService.findChallenge({
            type: TokenType.EmailChange,
            userId: user.id
        })
        if (
            !pending ||
            pending.claim.type !== TokenType.EmailChange ||
            !user.email ||
            !Value.Equal(pending.claim, this.emailChangeClaim(user, pending.claim.newEmail))
        )
            return undefined
        return { email: pending.claim.newEmail, expiresAt: pending.expiresAt }
    }

    async cancelEmailChange(userId: string): Promise<void> {
        await this.tokenService.cancelChallenge({ type: TokenType.EmailChange, userId })
    }

    async confirmEmailChange(
        session: AuthenticatedSession,
        email: string,
        code: string
    ): Promise<User> {
        let claim: EmailChangeClaim | undefined
        const [updatedUser, , originalUser] = await this.userStore.updateUser({
            userId: session.userId,
            fields: { email: normalizeEmailAddress(email), emailVerified: true },
            validator: (existingUser, fieldsToUpdate) => {
                this.requireAuthenticatedSession(session, existingUser, {
                    requireRecentAuthentication: true
                })
                if (!existingUser.email || !existingUser.emailVerified || !fieldsToUpdate.email) {
                    throw new InvalidChallengeError('account')
                }
                claim = this.emailChangeClaim(existingUser, fieldsToUpdate.email)
                return UpdateValidationResult.Proceed
            },
            participant: async (transaction, locks) => {
                assertExists(claim, 'Email change validation precedes challenge consumption')
                await this.tokenService.consumeChallenge(code, claim)(transaction, locks)
            }
        })
        if (originalUser.email) {
            await this.notifyAccountChange(updatedUser, {
                email: originalUser.email,
                changeType: AccountChangeType.Email,
                timestamp: updatedUser.updatedAt ?? new Date()
            })
        }
        return updatedUser
    }

    private emailChangeClaim(user: User, newEmail: string): EmailChangeClaim {
        assertExists(user.email, 'An email change requires a current email address')
        return {
            type: TokenType.EmailChange,
            userId: user.id,
            email: user.email,
            newEmail,
            sessionGeneration: sessionGenerationOf(user)
        }
    }

    private requireAuthenticatedSession(
        session: AuthenticatedSession,
        user: User,
        { requireRecentAuthentication }: { requireRecentAuthentication: boolean }
    ): void {
        requireSessionEligibleAccount(user)
        const now = new Date()
        if (!isSessionLiveForAccount(session, user, now)) throw new SessionNotLiveError()
        if (requireRecentAuthentication && !hasRecentAuthentication(session, now))
            throw new RecentAuthenticationRequiredError()
    }

    async linkExternalAccount({
        userId,
        externalId,
        service
    }: {
        userId: string
        externalId: string
        service: ExternalAuthService
    }): Promise<User> {
        return await this.userStore.addExternalId({ userId, externalId, service })
    }

    async unlinkExternalAccount({
        userId,
        externalId
    }: {
        userId: string
        externalId: string
    }): Promise<User> {
        const cleanExternalId = externalId.trim()
        return await this.userStore.removeExternalId(userId, cleanExternalId)
    }

    async setPassword({
        userId,
        secret,
        password
    }: {
        userId: string
        secret: string
        password: string
    }): Promise<User> {
        const cleanPassword = password.trim()
        if (cleanPassword.length < 12) {
            throw new InvalidPasswordError()
        }

        const account = await this.userStore.findById(userId)
        if (!account?.email || !canHoldAuthenticatedSession(account)) {
            throw new InvalidChallengeError('account')
        }
        const claim: AuthenticationChallengeClaim = {
            type: TokenType.PasswordReset,
            userId,
            email: account.email
        }
        const updatedUser = await this.userStore.updatePassword(userId, cleanPassword, {
            validate: (existingUser) => this.requireChallengeAccount(existingUser, claim),
            participant: this.tokenService.consumeChallenge(secret, claim)
        })
        await this.notifyAccountChange(updatedUser, {
            email: claim.email,
            changeType: AccountChangeType.Password,
            timestamp: updatedUser.updatedAt ?? new Date()
        })
        return updatedUser
    }

    // The Account change has committed by the time its Attention Notice is dispatched; the notice
    // is best effort (Notification Delivery), so a failed dispatch is reported, not the operation.
    private async notifyAccountChange(
        account: User,
        notification: Omit<AccountChangeNotice, keyof RecipientLanguage>
    ): Promise<void> {
        try {
            await this.taskService.sendAccountChangeNotificationEmail({
                ...notification,
                ...recipientLanguage(account)
            })
        } catch (error) {
            console.error('Account change notification was not dispatched', {
                userId: account.id,
                changeType: notification.changeType,
                error: error instanceof Error ? error.name : typeof error
            })
        }
    }

    private requireChallengeAccount(
        existingUser: StoredUser,
        claim: AuthenticationChallengeClaim
    ): void {
        if (!canHoldAuthenticatedSession(existingUser) || existingUser.email !== claim.email) {
            throw new InvalidChallengeError('account')
        }
    }

    async handleExternalAuth({
        service,
        externalId,
        email,
        emailVerified
    }: {
        service: ExternalAuthService
        externalId: string
        email?: string
        emailVerified?: boolean
    }): Promise<User> {
        const linkedUser = await this.userStore.findByExternalId(externalId, service)
        if (linkedUser) {
            requireSessionEligibleAccount(linkedUser)
            return linkedUser
        }

        if (email) {
            console.log('No user found by external_id, trying by email')
            const userByEmail = await this.userStore.findByEmail(email)
            if (userByEmail && emailVerified && userByEmail.emailVerified) {
                requireSessionEligibleAccount(userByEmail)
                console.log('Found user by email... linking external_id to user')
                return await this.userStore.addExternalId({
                    userId: userByEmail.id,
                    externalId,
                    service
                })
            }
        }

        return await this.userStore.createUser(<User>{
            id: nanoid(),
            status: UserStatus.Incomplete,
            email: email,
            emailVerified: emailVerified,
            roles: [Role.User],
            externalIds: [`${service}:${externalId}`]
        })
    }

    async verifyEmail(user: User, code: string): Promise<User> {
        if (!user.email) {
            throw new InvalidChallengeError('account')
        }
        const claim: AuthenticationChallengeClaim = {
            type: TokenType.EmailVerification,
            userId: user.id,
            email: user.email
        }
        const [updatedUser] = await this.userStore.updateUser({
            userId: user.id,
            fields: { emailVerified: true },
            validator: (existingUser) => {
                this.requireChallengeAccount(existingUser, claim)
                return UpdateValidationResult.Proceed
            },
            participant: this.tokenService.consumeChallenge(code, claim)
        })
        this.addListedUsernameIfActive(updatedUser)
        return updatedUser
    }

    async sendVerificationEmail(user: User): Promise<IssuedChallenge> {
        if (!user.email) {
            throw new EmailVerificationError()
        }
        const issued = await this.tokenService.issueChallenge({
            type: TokenType.EmailVerification,
            userId: user.id,
            email: user.email
        })
        await this.taskService.sendVerificationEmail({ userId: user.id, token: issued.secret })
        return issued
    }

    async sendPasswordResetEmail(user: User): Promise<IssuedChallenge | undefined> {
        if (!user.email || !canHoldAuthenticatedSession(user)) {
            return undefined
        }
        const issued = await this.tokenService.issueChallenge({
            type: TokenType.PasswordReset,
            userId: user.id,
            email: user.email
        })
        await this.taskService.sendPasswordResetEmail({
            userId: user.id,
            token: formatSetPasswordChallenge({ userId: user.id, secret: issued.secret })
        })
        await this.notifyAccountChange(user, {
            email: user.email,
            changeType: AccountChangeType.PasswordReset,
            timestamp: new Date()
        })
        return issued
    }

    async searchUsers(query: string): Promise<User[]> {
        const trimmed = query.trim()
        if (!trimmed) return []
        if (trimmed.includes('@')) {
            const user = await this.userStore.findByEmail(trimmed)
            return user ? [user] : []
        }
        const usernames = this.bestUsernameMatches(await this.userStore.findAllUsernames(), trimmed)
        const users = await Promise.all(
            usernames.map((username) => this.userStore.findByUsername(username))
        )
        return users.filter((user) => user !== undefined)
    }

    async assignRoles(userId: string, assignedRoles: AdminAssignableRole[]): Promise<User> {
        const user = await this.userStore.findById(userId)
        if (!user) {
            throw new NotFoundError({ type: 'User', id: userId })
        }
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            fields: { roles: withAssignedRoles(user.roles, assignedRoles) }
        })
        return updatedUser
    }

    async renameAccount(userId: string, username: string): Promise<User> {
        const [updatedUser, updatedFields, originalUser] = await this.userStore.updateUser({
            userId,
            fields: { username },
            validator: (existingUser) => {
                this.requireNotDeleted(existingUser)
                if (this.isUnclaimableUsername(username)) throw new UsernameNotAllowedError()
                return UpdateValidationResult.Proceed
            }
        })
        if (updatedFields.includes('username')) {
            this.removeListedUsername(originalUser.username)
            this.addListedUsernameIfActive(updatedUser)
            if (updatedUser.email) {
                await this.notifyAccountChange(updatedUser, {
                    email: updatedUser.email,
                    changeType: AccountChangeType.Username,
                    timestamp: updatedUser.updatedAt ?? new Date(),
                    username: updatedUser.username
                })
            }
        }
        return updatedUser
    }

    async banAccount(userId: string, actingUserId: string): Promise<User> {
        if (userId === actingUserId) {
            throw new AccountModerationError('You cannot ban your own account.')
        }
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            fields: { status: UserStatus.Inactive },
            validator: (existingUser) => {
                this.requireModeratable(existingUser, 'banned')
                return UpdateValidationResult.Proceed
            }
        })
        this.removeListedUsername(updatedUser.username)
        return updatedUser
    }

    async unbanAccount(userId: string): Promise<User> {
        const [updatedUser] = await this.userStore.updateUser({
            userId,
            // The store's completion check promotes a complete Account to Active in this commit
            fields: { status: UserStatus.Incomplete },
            validator: (existingUser) =>
                existingUser.status === UserStatus.Inactive
                    ? UpdateValidationResult.Proceed
                    : UpdateValidationResult.Cancel
        })
        this.addListedUsernameIfActive(updatedUser)
        return updatedUser
    }

    async deleteOwnAccount(session: AuthenticatedSession): Promise<[User, User]> {
        return this.deleteAccount(session.userId, (existing) => {
            this.requireAuthenticatedSession(session, existing, {
                requireRecentAuthentication: true
            })
            // At least one Administrator must remain, and none can remove another.
            if (existing.roles.includes(Role.Admin)) {
                throw new AccountModerationError("Administrator accounts can't be deleted.")
            }
        })
    }

    async deleteAccountAsAdministrator(
        userId: string,
        actingUserId: string
    ): Promise<[User, User]> {
        if (userId === actingUserId) {
            throw new AccountModerationError('Delete your own account from your profile.')
        }
        return this.deleteAccount(userId, (existing) =>
            this.requireModeratable(existing, 'deleted')
        )
    }

    private async deleteAccount(
        userId: string,
        validate: (existing: User) => void
    ): Promise<[User, User]> {
        const [tombstone, original] = await this.userStore.deleteUser(userId, validate)
        this.removeListedUsername(original.username)
        return [tombstone, original]
    }

    private requireModeratable(user: User, action: 'banned' | 'deleted'): void {
        this.requireNotDeleted(user)
        if (user.roles.includes(Role.Admin)) {
            throw new AccountModerationError(`An administrator cannot be ${action}.`)
        }
    }

    private isDisallowedUsername(username: string): boolean {
        return isOffensiveUsername(username) || this.isUnclaimableUsername(username)
    }

    private isUnclaimableUsername(username: string): boolean {
        return isReservedUsername(username) || isEmailLikeUsername(username)
    }

    private requireNotDeleted(user: User): void {
        if (user.status === UserStatus.Deleted) {
            throw new AccountModerationError('This account has been deleted.')
        }
    }

    async searchUsernames(query: string): Promise<string[]> {
        return this.bestUsernameMatches(await this.currentListedUsernames(), query.trim())
    }

    private bestUsernameMatches(usernames: string[], query: string): string[] {
        const [indexes, info, order] = this.uFuzzy.search(usernames, query)
        if (info && order) {
            return order.map((index) => usernames[info.idx[index]]).slice(0, 10)
        } else {
            return indexes?.map((index) => usernames[index]).slice(0, 10) ?? []
        }
    }

    extractExternalId(user: User, service: ExternalAuthService): string | undefined {
        const externalId = user.externalIds?.find((id) => id.startsWith(`${service}:`))
        if (!externalId) {
            return undefined
        }
        return externalId.split(':')[1]
    }

    // Each instance holds its own copy, so another instance's rename or ban reaches it on reload.
    private async currentListedUsernames(): Promise<string[]> {
        const now = Date.now()
        if (
            this.listedUsernamesLoadedAt === undefined ||
            now - this.listedUsernamesLoadedAt > LISTED_USERNAMES_LIFETIME_MS
        ) {
            this.listedUsernames = await this.userStore.findActiveUsernames()
            this.listedUsernamesLoadedAt = now
        }
        return this.listedUsernames
    }

    private addListedUsernameIfActive(user: User): void {
        if (user.status !== UserStatus.Active || !user.username) return
        const listed = user.username.toLowerCase()
        if (!this.listedUsernames.includes(listed)) this.listedUsernames.push(listed)
    }

    private removeListedUsername(username: string | undefined): void {
        if (username) remove(this.listedUsernames, username.toLowerCase())
    }
}
