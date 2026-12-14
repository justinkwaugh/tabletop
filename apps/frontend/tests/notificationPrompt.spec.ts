import { expect, test } from '@playwright/test'
import { GameStatus, PlayerStatus, Role, UserStatus, type Game, type User } from '@tabletop/common'
import { mockLibrary } from './fixtures/library'

const player: User = {
    id: 'prompt-player',
    username: 'Player',
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}
const game: Game = {
    id: 'prompt-table',
    name: 'Prompt table',
    typeId: 'landing-0',
    status: GameStatus.Started,
    isPublic: false,
    deleted: false,
    ownerId: player.id,
    config: {},
    hotseat: false,
    players: [
        {
            id: 'seat-1',
            isHuman: true,
            userId: player.id,
            name: 'Player',
            status: PlayerStatus.Joined
        },
        {
            id: 'seat-2',
            isHuman: true,
            userId: 'opponent',
            name: 'Opponent',
            status: PlayerStatus.Joined
        }
    ],
    state: {
        id: 'state',
        gameId: 'prompt-table',
        prng: { seed: 1, invocations: 0 },
        activePlayerIds: ['seat-1'],
        actionCount: 0,
        actionChecksum: 0,
        players: [],
        turnManager: { series: [], turnOrder: ['seat-1', 'seat-2'], turnCounts: {} },
        machineState: 'start',
        winningPlayerIds: []
    } as unknown as Game['state'],
    createdAt: new Date('2026-09-01'),
    winningPlayerIds: [],
    activePlayerIds: ['seat-1']
}

// A stand-in UI Artifact whose table fills the window below the site header, the way
// DefaultTableLayout sizes a real table.
const artifact = `
const store = (value) => ({ subscribe(run) { run(value); return () => {} }, set() {}, update() {} })
class Session {
    static supportsDeferredHistory = true
    constructor({ game, runtime }) {
        this.game = game
        this.primaryGame = game
        this.runtime = runtime
        this.isBusy = false
        this.bridge = {
            isExploring: store(false),
            gameHotseat: store(false),
            isViewingHistory: store(false),
            colors: store({}),
            gameState: store(undefined),
            showHistoryBeforeAction() {},
            showLiveGame() {},
            setChosenAdminPlayerId() {}
        }
        this.history = {}
    }
    listenToGame() {}
    stopListeningToGame() {}
    dispose() {}
}
const gameUI = {
    component: {},
    load: async () => ({}),
    mount(target) {
        const table = document.createElement('div')
        table.id = 'stand-in-table'
        table.style.height = 'calc(100dvh - var(--app-navbar-height, 0px) - var(--app-banner-height, 0px))'
        target.append(table)
        return { component: {}, destroy() { table.remove() } }
    }
}
export const UiDefinition = {
    info: {
        id: 'landing-0', thumbnailUrl: '/favicon-32x32.png',
        metadata: { name: 'Game 01', description: '', designer: '', year: '',
            minPlayers: 2, maxPlayers: 4, defaultPlayerCount: 2, version: '1.0.0' }
    },
    runtime: async () => ({ sessionClass: Session, gameUI })
}`

test('a table still fits the window while the notifications banner shows', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(Notification, 'permission', { get: () => 'default' })
    })
    await mockLibrary(page)
    await page.route('**/api/v1/user/self', (route) =>
        route.fulfill({ json: { payload: { user: player } } })
    )
    await page.route('**/api/v1/games/*', (route) =>
        route.fulfill({ json: { payload: { games: [game] } } })
    )
    await page.route('**/api/v1/game/get/prompt-table*', (route) =>
        route.fulfill({ json: { payload: { game, actions: [], historyComplete: true } } })
    )
    await page.route('**/games/landing-0/ui/1.0.0/index.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: artifact })
    )
    await page.setViewportSize({ width: 1280, height: 800 })

    await page.goto('/game/prompt-table')
    const table = page.locator('#stand-in-table')
    await expect(table).toBeAttached()
    await expect(page.locator('#default-banner')).toBeVisible()

    await expect
        .poll(async () => (await table.boundingBox())!.y + (await table.boundingBox())!.height)
        .toBe(800)
})
