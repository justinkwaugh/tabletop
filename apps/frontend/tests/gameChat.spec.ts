import { expect, test, type Page } from '@playwright/test'
import { GameStatus, PlayerStatus, Role, UserStatus, type Game, type User } from '@tabletop/common'
import { mockLibrary } from './fixtures/library'

const player: User = {
    id: 'chat-player',
    username: 'Player',
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}

function startedGame(id: string): Game {
    return {
        id,
        name: id,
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
            id: `${id}-state`,
            gameId: id,
            prng: { seed: 1, invocations: 0 },
            activePlayerIds: ['seat-1'],
            actionCount: 0,
            actionChecksum: 0,
            players: [],
            turnManager: { series: [], turnOrder: ['seat-1', 'seat-2'], turnCounts: {} },
            machineState: 'start',
            winningPlayerIds: []
        },
        createdAt: new Date('2026-09-01'),
        winningPlayerIds: [],
        activePlayerIds: ['seat-1']
    }
}

const games = [startedGame('table-a'), startedGame('table-b')]

// A Game Session claims the game's chat as it is built, as GameSession does.
const chattingTableArtifact = `
const store = (value) => ({ subscribe(run) { run(value); return () => {} }, set() {}, update() {} })
class Session {
    static supportsDeferredHistory = true
    constructor({ game, runtime, chatService }) {
        this.game = game
        this.primaryGame = game
        this.runtime = runtime
        this.chatService = chatService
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
        chatService.setGameId(game.id, { trackReadPosition: true })
        window.siteChat = chatService
    }
    listenToGame() {}
    stopListeningToGame() {}
    dispose() {}
}
const gameUI = {
    component: {},
    load: async () => ({}),
    mount(target, { props: { gameSession } }) {
        const table = document.createElement('div')
        table.id = 'stand-in-table'
        table.dataset.game = gameSession.game.id
        const other = gameSession.game.id === 'table-a' ? 'table-b' : 'table-a'
        const link = document.createElement('a')
        link.href = '/game/' + other
        link.textContent = 'Go to ' + other
        const send = document.createElement('button')
        send.textContent = 'Send chat'
        send.onclick = () => gameSession.chatService.sendGameChatMessage(
            { id: 'message-' + Date.now(), timestamp: new Date(), text: 'hello', playerId: 'seat-1' },
            gameSession.game.id
        )
        const leave = document.createElement('a')
        leave.href = '/dashboard'
        leave.textContent = 'Leave game'
        table.append(link, leave, send)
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

async function openRealtimeStreamsAtOnce(page: Page) {
    await page.addInitScript(() => {
        class OpenedStream extends EventTarget {
            onopen: (() => void) | null = null
            onmessage = null
            onerror = null
            constructor() {
                super()
                setTimeout(() => this.onopen?.(), 0)
            }
            close() {}
        }
        Object.defineProperty(window, 'EventSource', { value: OpenedStream })
    })
}

async function mockChattingTables(page: Page) {
    await mockLibrary(page)
    await openRealtimeStreamsAtOnce(page)
    await page.route('**/api/v1/user/self', (route) =>
        route.fulfill({ json: { payload: { user: player } } })
    )
    await page.route('**/api/v1/games/*', (route) =>
        route.fulfill({ json: { payload: { games } } })
    )
    await page.route('**/api/v1/sse/token', (route) =>
        route.fulfill({ json: { payload: { token: 'token' } } })
    )
    for (const game of games) {
        await page.route(`**/api/v1/game/get/${game.id}*`, (route) =>
            route.fulfill({ json: { payload: { game, actions: [], historyComplete: true } } })
        )
        await page.route(`**/api/v1/chat/game/${game.id}`, (route) =>
            route.fulfill({
                json: {
                    payload: {
                        chat: { id: `${game.id}-chat`, gameId: game.id, messages: [], checksum: 0 }
                    }
                }
            })
        )
        await page.route(`**/api/v1/chat/bookmark/${game.id}`, (route) =>
            route.fulfill({
                json: { payload: { bookmark: { id: 'bookmark', lastReadTimestamp: new Date(0) } } }
            })
        )
    }
    await page.route('**/api/v1/chat/message', (route) => {
        const { message } = route.request().postDataJSON()
        return route.fulfill({ json: { payload: { message, checksum: 0, missedMessages: [] } } })
    })
    await page.route('**/games/landing-0/ui/1.0.0/index.js', (route) =>
        route.fulfill({ contentType: 'text/javascript', body: chattingTableArtifact })
    )
}

async function openGameFromSite(page: Page, gameId: string, navigate: () => Promise<unknown>) {
    const chatLoaded = page.waitForResponse(`**/api/v1/chat/game/${gameId}`)
    await navigate()
    await expect(page.locator('#stand-in-table')).toHaveAttribute('data-game', gameId)
    await chatLoaded
}

async function sendChatMessage(page: Page) {
    const sent = page.waitForRequest('**/api/v1/chat/message', { timeout: 2000 })
    await page.getByRole('button', { name: 'Send chat' }).click()
    return (await sent).postDataJSON()
}

test('a chat message sends in the first game opened', async ({ page }) => {
    await mockChattingTables(page)
    await openGameFromSite(page, 'table-a', () => page.goto('/game/table-a'))

    expect(await sendChatMessage(page)).toMatchObject({ gameId: 'table-a' })
})

test('a chat message sends after moving from one game to another in the site', async ({ page }) => {
    await mockChattingTables(page)
    await openGameFromSite(page, 'table-a', () => page.goto('/game/table-a'))
    await openGameFromSite(page, 'table-b', () =>
        page.getByRole('link', { name: 'Go to table-b' }).click()
    )

    expect(await sendChatMessage(page)).toMatchObject({ gameId: 'table-b' })
})

test('leaving the game page lets go of its chat', async ({ page }) => {
    await mockChattingTables(page)
    await openGameFromSite(page, 'table-a', () => page.goto('/game/table-a'))
    await page.getByRole('link', { name: 'Leave game' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)

    await expect
        .poll(() =>
            page.evaluate(() => Reflect.get(Reflect.get(window, 'siteChat'), 'currentGameChat'))
        )
        .toBeUndefined()
})
