import {
    canHoldAuthenticatedSession,
    hasBetaAccess,
    Role,
    User,
    UserStatus
} from '@tabletop/common'
import { goto, invalidateAll } from '$app/navigation'
import { redirect } from '@sveltejs/kit'
import { AuthorizationCategory, type TabletopApi } from '@tabletop/frontend-components'
import {
    clearLoginContinuation,
    saveLoginContinuation,
    takeLoginContinuation
} from '$lib/utils/loginContinuation'
import { readStoredValue, removeStoredValue, writeStoredValue } from '$lib/utils/storedValue'
import { browserTimeZone } from '$lib/utils/timeZones'
import { localeForUser, pageShowsLocaleOf, startPageLocale } from '$lib/i18n/locale'
import { reauthentication } from '$lib/stores/reauthentication.svelte'

/**
 *
 * @class AuthorizationService
 *
 * @description
 * This service is responsible for loading and storing the current user for the session session and provides
 * an authorization method for checking if the current user is authorized to access a given route and will
 * redirect as needed if not authorized.
 *
 * Note that because svelte-kit does not allow async method calls in component script tags, the `getSessionUser`
 * method is synchronous and will return null until the session user has been loaded. This means the `initialize`
 * method must be called in a page or layout load method to ensure that the session user has been loaded
 * before calling `getSessionUser`.  Normally this is done indirectly by calling the `authorizeRoute` method,
 * but can also be called directly if desired.
 **/

export { AuthorizationCategory }

export class AuthorizationService {
    private sessionUser?: User | undefined = $state(undefined)
    private initialized: boolean = false
    private initializationPromise: Promise<void> | null = null
    private verification: Promise<boolean> = Promise.resolve(false)
    private static readonly storageKey = 'sessionUser'

    isAdmin: boolean = $derived(Boolean(this.sessionUser?.roles.includes(Role.Admin)))
    isDeveloper: boolean = $derived(Boolean(this.sessionUser?.roles.includes(Role.Developer)))
    hasBetaAccess: boolean = $derived(hasBetaAccess(this.sessionUser?.roles ?? []))
    canUseDeveloperTools: boolean = $derived(this.isAdmin || this.isDeveloper)
    debugViewEnabled: boolean = $state(false)
    adminCapabilitiesEnabled: boolean = $state(false)

    showDebug: boolean = $derived(this.canUseDeveloperTools && this.debugViewEnabled)
    actAsAdmin: boolean = $derived(this.isAdmin && this.adminCapabilitiesEnabled)

    constructor(
        private api: TabletopApi,
        private readonly onSessionUserSet: () => void,
        private readonly onSessionUserCleared: () => void,
        private readonly onSignedIn: (user: User) => void
    ) {}

    public async initialize(): Promise<void> {
        if (this.initialized) {
            return
        }

        const storedUser = readStoredValue(AuthorizationService.storageKey, User)
        startPageLocale(storedUser)
        if (storedUser) {
            this.setSessionUser(storedUser)
            this.initialized = true
            this.verification = this.verifyStoredSessionUser(storedUser)
            void this.verification.then(async (sessionChanged) => {
                if (sessionChanged) {
                    await invalidateAll()
                }
            })
            return
        }

        if (!this.initializationPromise) {
            this.initializationPromise = this.loadSessionUser().then(() => {
                this.initialized = true
                this.initializationPromise = null
            })
        }
        return this.initializationPromise
    }

    public async authorizeRoute({
        category,
        intendedUrl
    }: {
        category: AuthorizationCategory
        intendedUrl: URL
    }): Promise<boolean> {
        await this.initialize()
        const user = this.getSessionUser()

        let shouldRedirect = false
        switch (category) {
            case AuthorizationCategory.ActiveUser:
                if (user?.status !== UserStatus.Active) {
                    shouldRedirect = true
                }
                break
            case AuthorizationCategory.NoUser:
                if (user) {
                    shouldRedirect = true
                }
                break
            case AuthorizationCategory.Onboarding:
                if (user?.status !== UserStatus.Incomplete) {
                    shouldRedirect = true
                }
                break
        }

        if (shouldRedirect) {
            if (category === AuthorizationCategory.ActiveUser) {
                saveLoginContinuation(`${intendedUrl.pathname}${intendedUrl.search}`)
            }
            this.redirect(user)
            return false
        }
        return true
    }

    public async whenSessionVerified(): Promise<void> {
        await this.verification
    }

    public getSessionUser(): User | undefined {
        return this.sessionUser
    }

    public setSessionUser(user: User) {
        if (this.sessionUser?.id !== user.id) reauthentication.cancel()
        this.sessionUser = user
        writeStoredValue(AuthorizationService.storageKey, user)
        this.onSessionUserSet()
    }

    public clearSessionUser() {
        reauthentication.cancel()
        this.sessionUser = undefined
        removeStoredValue(AuthorizationService.storageKey)
        this.onSessionUserCleared()
    }

    public endExpiredSession() {
        this.clearSessionUser()
        this.reloadUnlessPageShowsLocaleOf(undefined)
    }

    public async onLogin(user: User) {
        reauthentication.cancel()
        this.adoptSessionUser(user)
        this.onSignedIn(user)

        if (user.status === UserStatus.Incomplete) {
            await this.navigateAs(user, '/onboarding')
            return
        }
        await this.navigateAs(user, takeLoginContinuation() ?? '/library')
    }

    public async logout() {
        // Forget the user before the session ends so a request it refuses never reads as an expiry
        this.forgetSessionUser()
        await this.api.logout()
        await this.navigateAs(undefined, '/')
    }

    public async onLogout() {
        this.forgetSessionUser()
        await this.navigateAs(undefined, '/')
    }

    private async navigateAs(user: User | undefined, path: string) {
        if (pageShowsLocaleOf(user)) {
            await goto(path)
        } else {
            window.location.assign(path)
        }
    }

    // A reload shows the language of the stored user, so reloading when it could not be stored would loop.
    private reloadUnlessPageShowsLocaleOf(user: User | undefined) {
        const storedUser = readStoredValue(AuthorizationService.storageKey, User)
        if (!pageShowsLocaleOf(user) && localeForUser(storedUser) === localeForUser(user)) {
            window.location.reload()
        }
    }

    private forgetSessionUser() {
        clearLoginContinuation()
        this.clearSessionUser()
    }

    private async loadSessionUser() {
        const sessionUser = await this.fetchSessionUser()
        if (sessionUser) {
            this.adoptSessionUser(sessionUser)
            this.reloadUnlessPageShowsLocaleOf(sessionUser)
        }
    }

    private async verifyStoredSessionUser(storedUser: User): Promise<boolean> {
        const sessionUser = await this.fetchSessionUser()
        if (sessionUser) {
            this.adoptSessionUser(sessionUser)
        } else {
            this.clearSessionUser()
        }
        this.reloadUnlessPageShowsLocaleOf(sessionUser)
        return sessionUser?.id !== storedUser.id || sessionUser.status !== storedUser.status
    }

    private adoptSessionUser(user: User) {
        this.setSessionUser(user)
        void this.fillMissingTimeZone(user)
        void this.reportSeenLocale(user)
    }

    private async reportSeenLocale(user: User) {
        const locale = localeForUser(user)
        if (user.seenLocale === locale) {
            return
        }
        try {
            const updatedUser = await this.api.updateUserSeenLocale(locale)
            if (this.sessionUser?.id === updatedUser.id) {
                this.setSessionUser(updatedUser)
            }
        } catch (error) {
            console.error('Could not save the language the site showed', error)
        }
    }

    private async fillMissingTimeZone(user: User) {
        if (user.timeZone) {
            return
        }
        try {
            const updatedUser = await this.api.updateUserTimeZone(browserTimeZone(), {
                onlyIfUnset: true
            })
            if (this.sessionUser?.id === updatedUser.id) {
                this.setSessionUser(updatedUser)
            }
        } catch (error) {
            console.error('Could not save the browser time zone', error)
        }
    }

    private async fetchSessionUser(): Promise<User | undefined> {
        try {
            const sessionUser = await this.api.getSelf()
            if (sessionUser && canHoldAuthenticatedSession(sessionUser)) {
                return sessionUser
            }
        } catch {
            // do nothing
        }
        return undefined
    }

    private redirect(user?: User) {
        switch (user?.status) {
            case UserStatus.Incomplete:
                redirect(302, '/onboarding')
                break
            case UserStatus.Active:
                redirect(302, takeLoginContinuation() ?? '/activeGamesCheck')
                break
            default:
                redirect(302, '/login')
                break
        }
    }
}
