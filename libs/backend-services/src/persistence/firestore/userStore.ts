import { isValidStorageId } from '../stores/storageId.js'
import { Timed, measure } from '../../diagnostics/requestTimings.js'
import {
    deletedAccountRecord,
    accountStatusAfterCompletionCheck,
    BaseError,
    canHoldAuthenticatedSession,
    ExternalAuthService,
    Role,
    nextSessionGeneration,
    sharesTimeDifference,
    User,
    UserStatus,
    type TimeWindow
} from '@tabletop/common'
import { requestForKey } from './cacheRequests.js'
import {
    CollectionReference,
    DocumentData,
    Firestore,
    PartialWithFieldValue,
    Query,
    QueryDocumentSnapshot,
    Timestamp
} from '@google-cloud/firestore'
import { StoredUser } from '../model/storedUser.js'
import bcrypt from 'bcrypt'
import { randomBytes } from 'node:crypto'
import {
    AlreadyExistsError,
    AuthenticationVerificationFailedError,
    InvalidIdError,
    NotFoundError,
    UnknownStorageError
} from '../stores/errors.js'

import {
    UserStore,
    type PasswordLogin,
    type AbandonedSignUpDeletion,
    type PasswordUpdateOptions
} from '../stores/userStore.js'
import type { SiteStatsUserSource } from '../stores/siteStatsStore.js'
import { isFirestoreError } from './errors.js'
import { UpdateValidationResult, UpdateValidator } from '../stores/validator.js'
import { TransactionParticipant } from '../stores/transaction.js'
import { RedisCacheService } from '../../cache/cacheService.js'
import type { CacheWriteLocks } from '../../cache/cacheWriteScope.js'
import type { TimeDifferenceVersion } from '../../users/timeDifferenceVersion.js'

const AGE_CONFIRMATION_INTRODUCED_AT = new Date('2026-11-12T00:00:00Z')
const PASSWORD_HASH_ROUNDS = 10

export class FirestoreUserStore implements UserStore, SiteStatsUserSource {
    readonly users: CollectionReference<StoredUser>
    readonly userUsernames: CollectionReference
    readonly userExternalIds: CollectionReference
    readonly userEmails: CollectionReference
    private unmatchableHash?: Promise<string>

    constructor(
        private cacheService: RedisCacheService,
        private firestore: Firestore,
        private timeDifferenceVersion: Pick<TimeDifferenceVersion, 'bump'>,
        private local: boolean = false
    ) {
        this.users = firestore.collection('users').withConverter<StoredUser>(userConverter)
        this.userUsernames = firestore.collection('userUsernames')
        this.userExternalIds = firestore.collection('userExternalIds')
        this.userEmails = firestore.collection('userEmails')
    }

    async findByUsername(username: string): Promise<User | undefined> {
        try {
            const cleanUsername = this.trimLowerString(username)
            const user = await this.findByUsernameIncludingPasswordHash(cleanUsername)
            this.recordRead()
            return this.sanitize(user)
        } catch (error) {
            this.handleError(error, username)
        }
    }

    async findByEmail(email: string): Promise<User | undefined> {
        return this.sanitize(await this.findByEmailIncludingPasswordHash(email))
    }

    private async findByEmailIncludingPasswordHash(email: string): Promise<StoredUser | undefined> {
        const cleanEmail = this.trimLowerString(email)
        try {
            const userDocs = await this.users.where('email', '==', cleanEmail).get()
            this.recordRead()
            return this.onlyOne<StoredUser>(userDocs.docs, 'email')
        } catch (error) {
            this.handleError(error, email)
        }
    }

    // A Username is matched before an Email Address, so an existing Username containing "@" keeps
    // signing in to its own Account.
    async findPasswordLogin(login: string): Promise<PasswordLogin> {
        const cleanLogin = this.trimLowerString(login)
        const byUsername = await this.findByUsernameIncludingPasswordHash(cleanLogin)
        if (byUsername || !cleanLogin.includes('@')) return this.passwordLogin(byUsername)
        return this.passwordLogin(await this.findByEmailIncludingPasswordHash(cleanLogin))
    }

    async findPasswordLoginById(userId: string): Promise<PasswordLogin> {
        return this.passwordLogin(await this.readUserIncludingPasswordHash(userId))
    }

    private passwordLogin(stored: StoredUser | undefined): PasswordLogin {
        const passwordHash = stored?.passwordHash
        const account = this.sanitize(stored)
        return {
            account,
            verifyPassword: async (password) =>
                (await this.validatePassword(password, passwordHash)) ? account : undefined
        }
    }

    async countUsersActivatedIn(window: TimeWindow): Promise<number> {
        const [activated, legacy] = await Promise.all([
            this.countQuery(
                this.users
                    .where('activatedAt', '>=', window.start)
                    .where('activatedAt', '<', window.end),
                'activated'
            ),
            this.countLegacyActivationsIn(window)
        ])
        return activated + legacy
    }

    // Accounts activated before activatedAt existed count on the day they were created
    private async countLegacyActivationsIn(window: TimeWindow): Promise<number> {
        try {
            const snapshot = await this.users
                .where('createdAt', '>=', window.start)
                .where('createdAt', '<', window.end)
                .select('status', 'activatedAt')
                .get()
            this.recordRead(snapshot.size)
            return snapshot.docs.filter((doc) => {
                const { status, activatedAt } = doc.data()
                return status === UserStatus.Active && !activatedAt
            }).length
        } catch (error) {
            this.handleError(error, 'activated')
        }
    }

    async countUsersWithStatus(status: UserStatus): Promise<number> {
        return this.countQuery(this.users.where('status', '==', status), status)
    }

    private async countQuery(query: Query, label: string): Promise<number> {
        try {
            const snapshot = await query.count().get()
            this.recordRead()
            return snapshot.data().count
        } catch (error) {
            this.handleError(error, label)
        }
    }

    async findByExternalId(
        externalId: string,
        service: ExternalAuthService
    ): Promise<User | undefined> {
        const compositeId = `${service}:${externalId}`
        try {
            const userDocs = await this.users
                .where('externalIds', 'array-contains', compositeId)
                .get()
            const user = this.onlyOne<StoredUser>(userDocs.docs, 'email')
            this.recordRead()
            return this.sanitize(user)
        } catch (error) {
            this.handleError(error, externalId)
        }
    }

    @Timed('store.user.findById')
    async findById(id: string): Promise<User | undefined> {
        return await this.cacheService.cachingGet(this.makeUserCacheKey(id), () =>
            this.readUser(id)
        )
    }

    @Timed('store.user.findByIds')
    async findByIds(ids: string[]): Promise<(User | undefined)[]> {
        if (!ids.length) return []
        // Read each account once, but answer every requested position, repeats included.
        const idsByKey = new Map(ids.map((id) => [this.makeUserCacheKey(id), id]))
        const keys = [...idsByKey.keys()]
        const users = await this.cacheService.cachingGetMulti<User>(keys, async (keys) => {
            return Promise.all(
                keys.map((key) => {
                    return this.readUser(requestForKey(idsByKey, key))
                })
            )
        })
        const usersById = new Map(
            keys.map((key, index) => [requestForKey(idsByKey, key), users[index]])
        )
        return ids.map((id) => usersById.get(id))
    }

    private async readUser(id: string): Promise<User | undefined> {
        return this.sanitize(await this.readUserIncludingPasswordHash(id))
    }

    private async readUserIncludingPasswordHash(id: string): Promise<StoredUser | undefined> {
        try {
            const doc = this.users.doc(id)
            const user = (await measure('firestore.user.get', () => doc.get())).data()
            this.recordRead()
            return user
        } catch (error) {
            this.handleError(error, id)
        }
    }

    async findAllUsernames(): Promise<string[]> {
        try {
            const usernames = await this.userUsernames.listDocuments()
            return usernames.map((doc) => doc.id)
        } catch (error) {
            this.handleError(error, 'all')
        }
    }

    async findActiveUsernames(): Promise<string[]> {
        try {
            const snapshot = await this.users
                .where('status', '==', UserStatus.Active)
                .select('cleanUsername')
                .get()
            this.recordRead(snapshot.size)
            return snapshot.docs.flatMap((doc) => {
                const { cleanUsername } = doc.data()
                return cleanUsername ? [cleanUsername] : []
            })
        } catch (error) {
            this.handleError(error, 'active')
        }
    }

    async createUser(
        user: User,
        password?: string,
        { confirmAge = false }: { confirmAge?: boolean } = {}
    ): Promise<User> {
        const newStoredUser = structuredClone(user) as StoredUser

        // Set dates
        newStoredUser.createdAt = new Date()
        newStoredUser.updatedAt = new Date()
        if (confirmAge) newStoredUser.ageConfirmedAt = newStoredUser.createdAt

        // Clean username
        if (newStoredUser.username) {
            console.log('Trimming username')
            newStoredUser.username = newStoredUser.username?.trim()
            newStoredUser.cleanUsername = this.trimLowerString(newStoredUser.username)
        }

        // Clean email
        if (newStoredUser.email) {
            newStoredUser.email = this.trimLowerString(newStoredUser.email)
        }

        // Ensure fields can be used for unique constraints
        if (newStoredUser.cleanUsername && !isValidStorageId(newStoredUser.cleanUsername)) {
            throw new InvalidIdError({ type: 'username', id: newStoredUser.cleanUsername })
        }

        if (newStoredUser.email && !isValidStorageId(newStoredUser.email)) {
            throw new InvalidIdError({ type: 'email', id: newStoredUser.email })
        }

        newStoredUser.externalIds.forEach((externalId: string) => {
            if (!isValidStorageId(externalId)) {
                throw new InvalidIdError({ type: 'externalId', id: externalId })
            }
        })

        if (password) {
            newStoredUser.passwordHash = await this.hashPassword(password)
        }

        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction
        ): Promise<StoredUser> => {
            // Unique fields
            if (newStoredUser.cleanUsername) {
                transaction.create(this.userUsernames.doc(newStoredUser.cleanUsername!), {})
            }

            if (newStoredUser.email) {
                transaction.create(this.userEmails.doc(newStoredUser.email!), {})
            }

            newStoredUser.externalIds.forEach((externalId: string) => {
                transaction.create(this.userExternalIds.doc(externalId), {})
            })

            if (this.local) {
                console.log('Checking user count')
                const snapshot = await this.users.count().get()
                if (snapshot.data().count === 0) {
                    console.log('Adding admin to first user')
                    newStoredUser.roles.push(Role.Admin)
                }
            }

            transaction.create(this.users.doc(newStoredUser.id), newStoredUser)
            return newStoredUser
        }

        const userCacheKey = this.makeUserCacheKey(user.id)

        try {
            const user = await this.cacheService.lockWhileWriting([userCacheKey], async () =>
                this.users.firestore.runTransaction(transactionBody)
            )
            return this.sanitize(user)
        } catch (error) {
            this.handleError(error, user.id)
        }
    }

    async updatePassword(
        userId: string,
        password: string,
        { validate, participant }: PasswordUpdateOptions = {}
    ): Promise<User> {
        try {
            const passwordHash = await this.hashPassword(password)
            const updatedUser = await this.cacheService.lockWhileWriting(
                [this.makeUserCacheKey(userId)],
                async (locks) =>
                    this.users.firestore.runTransaction(async (transaction) => {
                        const existingUser = (await transaction.get(this.users.doc(userId))).data()
                        this.recordRead()
                        if (!existingUser) {
                            throw new NotFoundError({ type: 'User', id: userId })
                        }
                        validate?.(existingUser)
                        await participant?.(transaction, locks)
                        const credentialFields = {
                            ...this.replacedCredentialFields(existingUser, passwordHash),
                            updatedAt: new Date()
                        }
                        transaction.update(this.users.doc(userId), credentialFields)
                        return { ...existingUser, ...credentialFields }
                    })
            )
            return this.sanitize(updatedUser)
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    private replacedCredentialFields(
        existingUser: StoredUser,
        passwordHash: string
    ): Required<Pick<StoredUser, 'passwordHash' | 'sessionGeneration'>> {
        return { passwordHash, sessionGeneration: nextSessionGeneration(existingUser) }
    }

    async updateUser({
        userId,
        fields,
        password,
        currentPassword,
        validator,
        participant,
        confirmAge = false
    }: {
        userId: string
        fields: Partial<User>
        password?: string
        currentPassword?: string
        validator?: UpdateValidator<StoredUser>
        participant?: TransactionParticipant
        confirmAge?: boolean
    }): Promise<[User, string[], User]> {
        const updateFields = structuredClone(fields) as Partial<StoredUser>

        if (updateFields.username) {
            updateFields.username = updateFields.username.trim()
            updateFields.cleanUsername = this.trimLowerString(updateFields.username)

            if (!isValidStorageId(updateFields.username)) {
                throw new InvalidIdError({ type: 'username', id: updateFields.username })
            }
        }

        if (updateFields.email) {
            updateFields.email = this.trimLowerString(updateFields.email)
            if (!isValidStorageId(updateFields.email)) {
                throw new InvalidIdError({ type: 'email', id: updateFields.email })
            }
        }

        if (updateFields.externalIds) {
            updateFields.externalIds.forEach((externalId: string) => {
                if (!isValidStorageId(externalId)) {
                    throw new InvalidIdError({ type: 'externalId', id: externalId })
                }
            })
        }

        if (password) {
            updateFields.passwordHash = await this.hashPassword(password)
        }

        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction,
            locks: CacheWriteLocks
        ): Promise<[StoredUser, string[], StoredUser]> => {
            const fieldsToUpdate = structuredClone(updateFields)
            const updatedFields: string[] = []
            const existingUser = (
                await transaction.get(this.users.doc(userId))
            ).data() as StoredUser
            this.recordRead()
            if (!existingUser) {
                throw new NotFoundError({ type: 'User', id: userId })
            }

            if (validator) {
                switch (validator(existingUser, fieldsToUpdate)) {
                    case UpdateValidationResult.Cancel:
                        return [existingUser, [], existingUser]
                }
            }
            if (existingUser.status === UserStatus.Deleted) {
                return [existingUser, [], existingUser]
            }

            // If a current password was provided, check it
            if (
                currentPassword &&
                !(await this.validatePassword(currentPassword, existingUser.passwordHash))
            ) {
                throw new AuthenticationVerificationFailedError({
                    type: 'User',
                    id: userId
                })
            }

            const updatedUser = structuredClone(existingUser)

            if (fieldsToUpdate.username && existingUser.username !== fieldsToUpdate.username) {
                updatedUser.username = fieldsToUpdate.username
                updatedUser.cleanUsername = fieldsToUpdate.cleanUsername
                updatedFields.push('username')
            }

            if (fieldsToUpdate.email && existingUser.email !== fieldsToUpdate.email) {
                updatedUser.email = fieldsToUpdate.email
                fieldsToUpdate.emailVerified ??= false

                updatedFields.push('email')
            }

            if (confirmAge && !existingUser.ageConfirmedAt) {
                fieldsToUpdate.ageConfirmedAt = new Date()
                updatedUser.ageConfirmedAt = fieldsToUpdate.ageConfirmedAt
                updatedFields.push('ageConfirmedAt')
            }

            if (fieldsToUpdate.preferences) {
                updatedUser.preferences = fieldsToUpdate.preferences
                updatedFields.push('preferences')
            }

            if (fieldsToUpdate.timeZone && existingUser.timeZone !== fieldsToUpdate.timeZone) {
                updatedUser.timeZone = fieldsToUpdate.timeZone
                updatedFields.push('timeZone')
            }

            if (
                fieldsToUpdate.seenLocale &&
                existingUser.seenLocale !== fieldsToUpdate.seenLocale
            ) {
                updatedUser.seenLocale = fieldsToUpdate.seenLocale
                updatedFields.push('seenLocale')
            }

            if (
                fieldsToUpdate.roles &&
                (fieldsToUpdate.roles.length !== existingUser.roles.length ||
                    fieldsToUpdate.roles.some((role, index) => role !== existingUser.roles[index]))
            ) {
                updatedUser.roles = fieldsToUpdate.roles
                updatedFields.push('roles')
            }

            if (
                fieldsToUpdate.emailVerified !== undefined &&
                existingUser.emailVerified !== fieldsToUpdate.emailVerified
            ) {
                updatedUser.emailVerified = fieldsToUpdate.emailVerified
                updatedFields.push('emailVerified')
            }

            if (fieldsToUpdate.externalIds) {
                // update for services using prefix, which is pretty annoying...
            }

            if (
                fieldsToUpdate.passwordHash &&
                existingUser.passwordHash !== fieldsToUpdate.passwordHash
            ) {
                const credentialFields = this.replacedCredentialFields(
                    existingUser,
                    fieldsToUpdate.passwordHash
                )
                fieldsToUpdate.sessionGeneration = credentialFields.sessionGeneration
                updatedUser.passwordHash = credentialFields.passwordHash
                updatedUser.sessionGeneration = credentialFields.sessionGeneration
                updatedFields.push('password')
            }

            if (
                updatedFields.includes('email') &&
                existingUser.emailVerified &&
                updatedUser.emailVerified
            ) {
                fieldsToUpdate.sessionGeneration = nextSessionGeneration(existingUser)
                updatedUser.sessionGeneration = fieldsToUpdate.sessionGeneration
            }

            if (fieldsToUpdate.status && existingUser.status !== fieldsToUpdate.status) {
                updatedUser.status = fieldsToUpdate.status
                updatedFields.push('status')
                if (!canHoldAuthenticatedSession(updatedUser)) {
                    fieldsToUpdate.sessionGeneration = nextSessionGeneration(existingUser)
                    updatedUser.sessionGeneration = fieldsToUpdate.sessionGeneration
                }
            }

            const status = accountStatusAfterCompletionCheck(
                updatedUser.status,
                this.satisfiesAccountCompletion(updatedUser, existingUser)
            )
            if (status !== updatedUser.status) {
                fieldsToUpdate.status = status
                updatedUser.status = status
                if (!updatedFields.includes('status')) updatedFields.push('status')
            }

            await participant?.(transaction, locks)

            this.replaceUniquenessEntries(transaction, existingUser, updatedUser)

            if (updatedFields.length > 0) {
                fieldsToUpdate.updatedAt = new Date()
                updatedUser.updatedAt = fieldsToUpdate.updatedAt
                updatedFields.push('updatedAt')

                // An account active before activatedAt existed takes its creation time, as the stats count it
                const activatedAt =
                    existingUser.activatedAt ??
                    (existingUser.status === UserStatus.Active
                        ? existingUser.createdAt
                        : undefined) ??
                    (updatedUser.status === UserStatus.Active
                        ? fieldsToUpdate.updatedAt
                        : undefined)
                if (activatedAt && !existingUser.activatedAt) {
                    fieldsToUpdate.activatedAt = activatedAt
                    updatedUser.activatedAt = activatedAt
                }

                transaction.update(this.users.doc(updatedUser.id), fieldsToUpdate)
            }

            return [updatedUser, updatedFields, existingUser]
        }

        const userCacheKey = this.makeUserCacheKey(userId)

        try {
            const [updatedUser, updatedFields, existingUser] =
                await this.cacheService.lockWhileWriting([userCacheKey], async (locks) =>
                    this.users.firestore.runTransaction((transaction) =>
                        transactionBody(transaction, locks)
                    )
                )

            const sharedBefore = sharesTimeDifference(existingUser.preferences)
            const sharedAfter = sharesTimeDifference(updatedUser.preferences)
            if (
                sharedBefore !== sharedAfter ||
                (updatedFields.includes('timeZone') && sharedAfter)
            ) {
                await this.timeDifferenceChanged(userId)
            }
            return [this.sanitize(updatedUser), updatedFields, this.sanitize(existingUser)]
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    async addExternalId({
        userId,
        externalId,
        service
    }: {
        userId: string
        externalId: string
        service: ExternalAuthService
    }): Promise<User> {
        if (!isValidStorageId(externalId)) {
            throw new InvalidIdError({ type: 'externalId', id: externalId })
        }

        const compositeId = `${service}:${externalId}`
        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction
        ): Promise<StoredUser> => {
            const userToUpdate = (
                await transaction.get(this.users.doc(userId))
            ).data() as StoredUser
            this.recordRead()
            if (!userToUpdate) {
                throw new NotFoundError({ type: 'User', id: userId })
            }

            if (userToUpdate.externalIds.includes(compositeId)) {
                throw Error(
                    `User with id ${userId} already is linked to ${service} account ${externalId}`
                )
            }

            const storedUser = userToUpdate
            storedUser.externalIds.push(compositeId)

            const doc = this.users.doc(storedUser.id)
            transaction.update(doc, { externalIds: storedUser.externalIds })

            transaction.create(this.userExternalIds.doc(compositeId), {})
            return storedUser
        }

        const userCacheKey = this.makeUserCacheKey(userId)

        try {
            const user = await this.cacheService.lockWhileWriting([userCacheKey], async () =>
                this.users.firestore.runTransaction(transactionBody)
            )
            return this.sanitize(user)
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    async removeExternalId(userId: string, externalId: string): Promise<User> {
        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction
        ): Promise<StoredUser> => {
            const userToUpdate = (
                await transaction.get(this.users.doc(userId))
            ).data() as StoredUser
            this.recordRead()
            if (!userToUpdate) {
                throw new NotFoundError({ type: 'User', id: userId })
            }

            const storedUser = structuredClone(userToUpdate)
            storedUser.externalIds = storedUser.externalIds.filter((id) => id !== externalId)

            const doc = this.users.doc(storedUser.id)
            transaction.update(doc, { externalIds: storedUser.externalIds })
            transaction.delete(this.userExternalIds.doc(externalId), {})
            return storedUser
        }

        const userCacheKey = this.makeUserCacheKey(userId)

        try {
            const user = await this.cacheService.lockWhileWriting([userCacheKey], async () =>
                this.users.firestore.runTransaction(transactionBody)
            )
            return this.sanitize(user)
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    private replaceUniquenessEntries(
        transaction: FirebaseFirestore.Transaction,
        existingUser: StoredUser,
        updatedUser: StoredUser
    ) {
        if (existingUser.cleanUsername !== updatedUser.cleanUsername) {
            if (existingUser.cleanUsername) {
                transaction.delete(this.userUsernames.doc(existingUser.cleanUsername))
            }
            if (updatedUser.cleanUsername) {
                transaction.create(this.userUsernames.doc(updatedUser.cleanUsername), {})
            }
        }

        if (existingUser.email !== updatedUser.email) {
            if (existingUser.email) {
                transaction.delete(this.userEmails.doc(existingUser.email))
            }
            if (updatedUser.email) {
                transaction.create(this.userEmails.doc(updatedUser.email), {})
            }
        }
    }

    private satisfiesAccountCompletion(user: StoredUser, existingUser: StoredUser): boolean {
        return Boolean(
            user.cleanUsername &&
            user.email &&
            user.emailVerified === true &&
            (user.ageConfirmedAt || this.predatesAgeConfirmation(existingUser))
        )
    }

    // Accounts created or activated before Age Confirmation was introduced are not asked for it.
    private predatesAgeConfirmation(user: StoredUser): boolean {
        return (
            Boolean(user.activatedAt) ||
            user.status === UserStatus.Active ||
            (user.createdAt instanceof Date && user.createdAt < AGE_CONFIRMATION_INTRODUCED_AT)
        )
    }

    private async findByUsernameIncludingPasswordHash(
        username: string
    ): Promise<StoredUser | undefined> {
        try {
            const userDocs = await this.users.where('cleanUsername', '==', username).get()
            this.recordRead()
            return this.onlyOne(userDocs.docs, 'username')
        } catch (error) {
            this.handleError(error, username)
        }
    }

    private onlyOne<T>(docs: DocumentData[], fieldName: string): T | undefined {
        if (docs.length === 0) {
            return undefined
        }
        if (docs.length > 1) {
            throw Error(`Multiple entries with the same ${fieldName}`)
        }
        return docs[0].data() as T
    }

    private sanitize(user: StoredUser): User
    private sanitize(user: StoredUser | undefined): User | undefined
    private sanitize(user: StoredUser | undefined): User | undefined {
        if (!user) return user

        if (user.passwordHash) {
            user.hasPassword = true
        } else {
            user.hasPassword = false
        }

        delete user.passwordHash
        delete user.cleanUsername
        return user
    }

    async deleteUser(
        userId: string,
        validate?: (existing: StoredUser) => void
    ): Promise<[User, User]> {
        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction
        ): Promise<[StoredUser, StoredUser]> => {
            const existing = (await transaction.get(this.users.doc(userId))).data()
            this.recordRead()
            if (!existing) throw new NotFoundError({ type: 'User', id: userId })
            validate?.(existing)

            const now = new Date()
            const tombstone: StoredUser = {
                ...deletedAccountRecord(existing, now),
                createdAt: existing.createdAt
            }
            this.releaseReservations(transaction, existing)
            transaction.set(this.users.doc(userId), tombstone)
            return [tombstone, existing]
        }

        try {
            const [tombstone, existing] = await this.cacheService.lockWhileWriting(
                [this.makeUserCacheKey(userId)],
                async () => this.users.firestore.runTransaction(transactionBody)
            )
            if (sharesTimeDifference(existing.preferences)) await this.timeDifferenceChanged(userId)
            return [this.sanitize(tombstone), this.sanitize(existing)]
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    // Lists that show time differences revalidate on the hour anyway, so a lost bump only delays.
    private async timeDifferenceChanged(userId: string): Promise<void> {
        try {
            await this.timeDifferenceVersion.bump()
        } catch (error) {
            console.warn('Could not bump the time difference version', { userId, error })
        }
    }

    async findIncompleteUsers(): Promise<User[]> {
        try {
            const snapshot = await this.users.where('status', '==', UserStatus.Incomplete).get()
            this.recordRead(Math.max(1, snapshot.size))
            return snapshot.docs.map((document) => this.sanitize(document.data()))
        } catch (error) {
            this.handleError(error, UserStatus.Incomplete)
        }
    }

    async findActiveUserIds(): Promise<string[]> {
        try {
            const snapshot = await this.users
                .where('status', '==', UserStatus.Active)
                .select()
                .get()
            this.recordRead(Math.max(1, snapshot.size))
            return snapshot.docs.map((document) => document.id)
        } catch (error) {
            this.handleError(error, UserStatus.Active)
        }
    }

    async deleteAbandonedSignUp(
        userId: string,
        isAbandoned: (existing: StoredUser) => boolean
    ): Promise<AbandonedSignUpDeletion> {
        const transactionBody = async (
            transaction: FirebaseFirestore.Transaction
        ): Promise<AbandonedSignUpDeletion> => {
            const existing = (await transaction.get(this.users.doc(userId))).data()
            this.recordRead()
            if (!existing) return 'missing'
            if (!isAbandoned(existing)) return 'kept'
            this.releaseReservations(transaction, existing)
            transaction.delete(this.users.doc(userId))
            return 'deleted'
        }

        try {
            return await this.cacheService.lockWhileWriting(
                [this.makeUserCacheKey(userId)],
                async () => this.users.firestore.runTransaction(transactionBody)
            )
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    private releaseReservations(
        transaction: FirebaseFirestore.Transaction,
        existing: StoredUser
    ): void {
        if (existing.cleanUsername) {
            transaction.delete(this.userUsernames.doc(existing.cleanUsername))
        }
        if (existing.email) transaction.delete(this.userEmails.doc(existing.email))
        for (const externalId of existing.externalIds) {
            transaction.delete(this.userExternalIds.doc(externalId))
        }
    }

    async deletePreferences(userId: string): Promise<void> {
        try {
            await this.users.firestore.recursiveDelete(
                this.users.doc(userId).collection('preferences')
            )
        } catch (error) {
            this.handleError(error, userId)
        }
    }

    async hashPassword(password: string) {
        const trimmed = password.trim()
        return await bcrypt.hash(trimmed, PASSWORD_HASH_ROUNDS)
    }

    // A missing account or password is checked against an unmatchable hash so that the refusal
    // takes as long as a wrong password and does not reveal which usernames or emails exist.
    async validatePassword(password: string, passwordHash?: string) {
        const trimmed = password.trim()
        try {
            const matches = await bcrypt.compare(
                trimmed,
                passwordHash ?? (await this.unmatchablePasswordHash())
            )
            return Boolean(passwordHash) && matches
        } catch {
            return false
        }
    }

    private unmatchablePasswordHash(): Promise<string> {
        this.unmatchableHash ??= bcrypt.hash(randomBytes(32).toString('hex'), PASSWORD_HASH_ROUNDS)
        return this.unmatchableHash
    }

    private handleError(error: unknown, id: string): never {
        console.log(error)
        if (error instanceof BaseError) {
            throw error
        } else if (isFirestoreError(error) && error.code === 6) {
            // Extract the field from the error message
            let field = 'id'
            if (error.message.includes('userUsernames')) {
                field = 'username'
            } else if (error.message.includes('userEmails')) {
                field = 'email'
            } else if (error.message.includes('userExternalIds')) {
                field = 'externalId'
            }
            throw new AlreadyExistsError({
                type: 'User',
                id,
                field,
                cause: error instanceof Error ? error : undefined
            })
        } else {
            throw new UnknownStorageError({
                type: 'User',
                id,
                cause: error instanceof Error ? error : undefined
            })
        }
    }

    private trimLowerString(value: string): string {
        return value.trim().toLowerCase()
    }

    private recordRead(count?: number) {
        try {
            this.cacheService.incrementValue('db-read-user', count).catch((error) => {
                console.error('Failed to increment user reads', error)
            })
        } catch (error) {
            console.error('Failed to increment user reads', error)
        }
    }

    private makeUserCacheKey(userId: string) {
        return `user-${userId}`
    }
}

const userConverter = {
    toFirestore(user: StoredUser): PartialWithFieldValue<StoredUser> {
        return user
    },
    fromFirestore(snapshot: QueryDocumentSnapshot): StoredUser {
        const data = snapshot.data() as StoredUser
        // Convert back to dates
        data.createdAt = toDate(data.createdAt)
        data.updatedAt = toDate(data.updatedAt)
        data.deletedAt = toDate(data.deletedAt)
        data.activatedAt = toDate(data.activatedAt)
        data.ageConfirmedAt = toDate(data.ageConfirmedAt)

        return data
    }
}

function toDate(value: unknown): Date | undefined {
    return value instanceof Timestamp ? value.toDate() : undefined
}
