import { beforeEach, describe, expect, it, vi } from 'vitest'
import { assertExists, Role, UserStatus, type User } from '@tabletop/common'
import { APIError, TabletopApi } from '@tabletop/frontend-components'
import { goto, invalidateAll } from '$app/navigation'
import { AuthorizationService } from './authorizationService.svelte.js'
import { stubLocalStorage, stubSessionStorage } from '$lib/test/localStorageStub'
import { reauthentication } from '$lib/stores/reauthentication.svelte'
import { signInWithGoogle } from '$lib/utils/googleSignIn'
import { getLocale } from '$lib/paraglide/runtime'

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }))

beforeEach(() => {
    stubLocalStorage()
    stubSessionStorage()
    vi.mocked(invalidateAll).mockClear()
    reauthentication.cancel()
})

function createUser(roles: Role[]): User {
    return {
        id: 'user-id',
        status: UserStatus.Active,
        roles,
        externalIds: []
    }
}

describe('AuthorizationService beta access', () => {
    it.each([
        { roles: [Role.User, Role.BetaTester], expected: true },
        { roles: [Role.Developer], expected: true },
        { roles: [Role.Admin], expected: true },
        { roles: [Role.User, Role.AlphaTester], expected: false },
        { roles: [Role.User], expected: false }
    ])('is $expected for $roles', ({ roles, expected }) => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser(roles))
        expect(service.hasBetaAccess).toBe(expected)
    })
})

describe('AuthorizationService developer tools', () => {
    it.each([
        { roles: [Role.Developer], expected: true },
        { roles: [Role.Admin], expected: true },
        { roles: [Role.User], expected: false }
    ])('allows developer tools for $roles', ({ roles, expected }) => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser(roles))

        expect(service.canUseDeveloperTools).toBe(expected)

        service.debugViewEnabled = true
        expect(service.showDebug).toBe(expected)
    })

    it('does not grant admin capabilities to a developer', () => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser([Role.Developer]))
        service.adminCapabilitiesEnabled = true

        expect(service.isDeveloper).toBe(true)
        expect(service.isAdmin).toBe(false)
        expect(service.actAsAdmin).toBe(false)
    })
})

describe('AuthorizationService session lifecycle', () => {
    it('cannot replay a saved Google link after logout and another account signs in', async () => {
        const api = new TabletopApi()
        const first = { ...createUser([Role.User]), id: 'first', timeZone: 'UTC' }
        const second = { ...createUser([Role.User]), id: 'second', timeZone: 'UTC' }
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(first)
        const link = vi
            .spyOn(api, 'linkGoogle')
            .mockRejectedValueOnce(
                new APIError({
                    name: 'RecentAuthenticationRequiredError',
                    message: 'Confirm your identity'
                })
            )
            .mockResolvedValue(first)
        await signInWithGoogle({
            credential: 'first-account-credential',
            mode: 'link',
            api,
            session: service,
            report: vi.fn()
        })
        const pending = reauthentication.pending
        assertExists(pending, 'Google linking requested confirmation')
        await service.onLogout()
        await service.onLogin(second)
        await reauthentication.complete(pending)
        expect(link).toHaveBeenCalledTimes(1)
        expect(service.getSessionUser()?.id).toBe(second.id)
    })

    it('cancels confirmation when another account is adopted', () => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser([Role.User]))
        reauthentication.request({ purpose: 'link-google', retry: vi.fn() })
        service.setSessionUser({ ...createUser([Role.User]), id: 'another-user' })
        expect(reauthentication.pending).toBeUndefined()
    })

    it('cancels confirmation on a new login to the same account', async () => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        const user = { ...createUser([Role.User]), timeZone: 'UTC' }
        service.setSessionUser(user)
        reauthentication.request({ purpose: 'link-google', retry: vi.fn() })
        await service.onLogin(user)
        expect(reauthentication.pending).toBeUndefined()
    })

    it('keeps confirmation during a profile refresh for the same account', () => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        const user = createUser([Role.User])
        service.setSessionUser(user)
        reauthentication.request({ purpose: 'link-google', retry: vi.fn() })
        const pending = reauthentication.pending
        service.setSessionUser({ ...user, timeZone: 'UTC' })
        expect(reauthentication.pending).toBe(pending)
    })

    it('does not reopen confirmation when an old request is refused after logout', async () => {
        const service = new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser([Role.User]))
        const response = Promise.withResolvers<void>()
        const request = reauthentication.run({
            purpose: 'link-google',
            retry: () => response.promise
        })
        service.clearSessionUser()
        response.reject(
            new APIError({
                name: 'RecentAuthenticationRequiredError',
                message: 'Confirm your identity'
            })
        )
        await request
        expect(reauthentication.pending).toBeUndefined()
    })

    it('notifies after establishing a session and after signing out and back in', () => {
        const onSessionUserSet = vi.fn()
        const service = new AuthorizationService(
            new TabletopApi(),
            onSessionUserSet,
            vi.fn(),
            vi.fn()
        )
        expect(onSessionUserSet).not.toHaveBeenCalled()
        service.setSessionUser(createUser([Role.User]))
        expect(onSessionUserSet).toHaveBeenCalledTimes(1)
        expect(service.getSessionUser()?.id).toBe('user-id')
        service.clearSessionUser()
        expect(onSessionUserSet).toHaveBeenCalledTimes(1)
        service.setSessionUser(createUser([Role.User]))
        expect(onSessionUserSet).toHaveBeenCalledTimes(2)
    })

    it('forgets the user before the session ends when signing out', async () => {
        const api = new TabletopApi()
        let endSession: () => void = () => {}
        vi.spyOn(api, 'logout').mockReturnValue(
            new Promise((resolve) => {
                endSession = resolve
            })
        )
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        service.setSessionUser(createUser([Role.User]))

        const signingOut = service.logout()
        expect(service.getSessionUser()).toBeUndefined()
        expect(api.logout).toHaveBeenCalledTimes(1)

        endSession()
        await signingOut
        expect(goto).toHaveBeenCalledWith('/')
    })

    it.each([true, false])(
        'only notifies when session restoration finds a user: %s',
        async (signedIn) => {
            const api = new TabletopApi()
            vi.spyOn(api, 'getSelf').mockResolvedValue(
                signedIn ? createUser([Role.User]) : undefined
            )
            const onSessionUserSet = vi.fn()
            const service = new AuthorizationService(api, onSessionUserSet, vi.fn(), vi.fn())
            await Promise.all([service.initialize(), service.initialize()])
            expect(onSessionUserSet).toHaveBeenCalledTimes(signedIn ? 1 : 0)
            expect(api.getSelf).toHaveBeenCalledTimes(1)
        }
    )
})

describe('AuthorizationService stored session user', () => {
    function storeUser(user: User) {
        new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn()).setSessionUser(user)
    }

    function pendingSelf(api: TabletopApi) {
        let resolveSelf: (user: User | undefined) => void = () => {}
        vi.spyOn(api, 'getSelf').mockReturnValue(
            new Promise((resolve) => {
                resolveSelf = resolve
            })
        )
        return (user: User | undefined) => resolveSelf(user)
    }

    it('initializes from the stored user without waiting for the server', async () => {
        storeUser(createUser([Role.User]))
        const api = new TabletopApi()
        pendingSelf(api)
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())

        await service.initialize()

        expect(service.getSessionUser()?.id).toBe('user-id')
        expect(api.getSelf).toHaveBeenCalledTimes(1)
    })

    it('keeps an unchanged session without rerunning route loads', async () => {
        storeUser(createUser([Role.User]))
        const api = new TabletopApi()
        const resolveSelf = pendingSelf(api)
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        await service.initialize()

        resolveSelf(createUser([Role.User, Role.Admin]))
        await service.whenSessionVerified()

        expect(service.isAdmin).toBe(true)
        expect(invalidateAll).not.toHaveBeenCalled()
    })

    it('clears an expired session and reruns route loads', async () => {
        storeUser(createUser([Role.User]))
        const api = new TabletopApi()
        const resolveSelf = pendingSelf(api)
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        await service.initialize()

        resolveSelf(undefined)
        await service.whenSessionVerified()

        expect(service.getSessionUser()).toBeUndefined()
        expect(localStorage.getItem('sessionUser')).toBeNull()
        await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledTimes(1))
    })

    it('reruns route loads when the verified status differs', async () => {
        storeUser(createUser([Role.User]))
        const api = new TabletopApi()
        const resolveSelf = pendingSelf(api)
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        await service.initialize()

        resolveSelf({ ...createUser([Role.User]), status: UserStatus.Incomplete })
        await service.whenSessionVerified()

        expect(service.getSessionUser()?.status).toBe(UserStatus.Incomplete)
        await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledTimes(1))
    })

    it('waits for the server when the stored user is unreadable', async () => {
        localStorage.setItem('sessionUser', '{"id":1}')
        const api = new TabletopApi()
        const resolveSelf = pendingSelf(api)
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())

        const initialization = service.initialize()
        expect(service.getSessionUser()).toBeUndefined()
        resolveSelf(createUser([Role.User]))
        await initialization

        expect(service.getSessionUser()?.id).toBe('user-id')
    })

    it('forgets the stored user and notifies when the session is cleared', () => {
        const onSessionUserCleared = vi.fn()
        const service = new AuthorizationService(
            new TabletopApi(),
            vi.fn(),
            onSessionUserCleared,
            vi.fn()
        )
        service.setSessionUser(createUser([Role.User]))

        service.clearSessionUser()

        expect(localStorage.getItem('sessionUser')).toBeNull()
        expect(onSessionUserCleared).toHaveBeenCalledTimes(1)
    })
})

describe('AuthorizationService seen language', () => {
    function signedInUser(seenLocale?: string): User {
        return { ...createUser([Role.User]), timeZone: 'UTC', seenLocale }
    }

    function loadWithServerUser(serverUser: User) {
        const api = new TabletopApi()
        vi.spyOn(api, 'getSelf').mockResolvedValue(serverUser)
        const report = vi
            .spyOn(api, 'updateUserSeenLocale')
            .mockImplementation(async (locale) => ({ ...serverUser, seenLocale: locale }))
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        return { service, report }
    }

    it('does not report a page load in the language the server already has', async () => {
        const { service, report } = loadWithServerUser(signedInUser(getLocale()))
        await service.initialize()

        expect(report).not.toHaveBeenCalled()
    })

    it('reports a different language once and keeps the saved user', async () => {
        const { service, report } = loadWithServerUser(signedInUser())
        await service.initialize()

        await vi.waitFor(() => expect(service.getSessionUser()?.seenLocale).toBe(getLocale()))
        expect(report).toHaveBeenCalledTimes(1)
        expect(report).toHaveBeenCalledWith(getLocale())
    })

    it('does not report again when a stored user is verified unchanged', async () => {
        const storedUser = signedInUser(getLocale())
        new AuthorizationService(new TabletopApi(), vi.fn(), vi.fn(), vi.fn()).setSessionUser(
            storedUser
        )
        const { service, report } = loadWithServerUser(storedUser)
        await service.initialize()
        await service.whenSessionVerified()

        expect(report).not.toHaveBeenCalled()
    })

    it('reports a different language on sign-in', async () => {
        const api = new TabletopApi()
        const report = vi
            .spyOn(api, 'updateUserSeenLocale')
            .mockImplementation(async (locale) => signedInUser(locale))
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        await service.onLogin(signedInUser())

        expect(report).toHaveBeenCalledTimes(1)
        expect(report).toHaveBeenCalledWith(getLocale())
    })

    it('keeps the session when the report fails', async () => {
        const api = new TabletopApi()
        vi.spyOn(api, 'getSelf').mockResolvedValue(signedInUser())
        vi.spyOn(api, 'updateUserSeenLocale').mockRejectedValue(new Error('offline'))
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        const service = new AuthorizationService(api, vi.fn(), vi.fn(), vi.fn())
        await service.initialize()

        await vi.waitFor(() => expect(logged).toHaveBeenCalledTimes(1))
        expect(service.getSessionUser()?.id).toBe('user-id')
        logged.mockRestore()
    })
})
