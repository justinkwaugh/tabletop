import { expect, test, type Page } from '@playwright/test'
import type { Game, Tournament, User } from '@tabletop/common'
import { GameResult, GameStatus, PlayerStatus, UserStatus, Role } from '@tabletop/common'
import { mockLibrary, mockTitles } from './fixtures/library'

const player: User = {
    id: 'library-player',
    username: 'Player',
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}
function game(id: string, name: string, mine: boolean): Game {
    return {
        id,
        name,
        typeId: 'landing-0',
        status: mine ? GameStatus.Started : GameStatus.WaitingForPlayers,
        isPublic: true,
        deleted: false,
        ownerId: mine ? player.id : 'other-player',
        config: {},
        hotseat: false,
        players: [
            {
                id: 'seat-1',
                isHuman: true,
                userId: mine ? player.id : 'other-player',
                name: mine ? 'Player' : 'Other player',
                status: PlayerStatus.Joined
            },
            { id: 'seat-2', isHuman: true, name: '', status: PlayerStatus.Open }
        ],
        createdAt: new Date('2026-09-01'),
        winningPlayerIds: [],
        activePlayerIds: mine ? ['seat-1'] : []
    }
}
function tournament(id: string): Tournament {
    return {
        id,
        name: `Tournament ${id}`,
        description: '',
        organizerId: 'organizer',
        status: 'open',
        revision: 1,
        rules: {
            titleId: 'landing-0',
            tableSize: 2,
            registration: { kind: 'whenFull', capacity: 5 },
            concurrency: 1,
            gameConfig: {},
            scoring: 'splitWinsV1'
        },
        format: {
            kind: 'mini',
            stages: [{ id: 'stage-one', name: 'Main event', gamesPerEntrant: 4 }]
        },
        entrants: [],
        stages: [],
        createdAt: 1,
        updatedAt: 1
    }
}

test.beforeEach(async ({ page }) => {
    await mockLibrary(page)
    await page.route('**/api/v1/user/self', (route) =>
        route.fulfill({ json: { payload: { user: player } } })
    )
    await page.route('**/api/v1/games/mine*', (route) =>
        route.fulfill({ json: { payload: { games: [] } } })
    )
    await page.route('**/api/v1/games/open/*', (route) =>
        route.fulfill({ json: { payload: { games: [] } } })
    )
    await page.route('**/api/v1/games/activity/*', (route) =>
        route.fulfill({
            json: { status: 'ok', payload: { activity: { inProgress: [], recentlyFinished: [] } } }
        })
    )
    await page.route('**/api/v1/tournaments/**', (route) =>
        route.fulfill({ json: { status: 'ok', payload: { tournaments: [] } } })
    )
})

for (const scenario of [
    { name: 'portrait', viewport: 390, width: 300, height: 400 },
    { name: 'square', viewport: 320, width: 640, height: 640 },
    { name: 'landscape', viewport: 390, width: 640, height: 400 }
]) {
    test(`Safari ${scenario.name} cover has its final dimensions before the navigation snapshot`, async ({
        page,
        browserName
    }) => {
        test.skip(browserName !== 'webkit', 'Exercises Safari transition capture sizing')
        await page.setViewportSize({ width: scenario.viewport, height: 844 })
        await page.route('**/favicon-32x32.png', (route) =>
            route.fulfill({
                contentType: 'image/svg+xml',
                body: `<svg xmlns="http://www.w3.org/2000/svg" width="${scenario.width}" height="${scenario.height}"><rect width="100%" height="100%" fill="teal"/></svg>`
            })
        )
        await page.addInitScript(() => {
            const start = document.startViewTransition.bind(document)
            document.startViewTransition = (update) => {
                const root = document.documentElement
                delete root.dataset.coverFinished
                const transition = start(update)
                void transition.ready.then(() => {
                    const cover = document.querySelector('img[data-game-cover="landing-0"]')
                    const box = cover?.getBoundingClientRect()
                    root.dataset.snapshotCoverSize = JSON.stringify({
                        width: box?.width,
                        height: box?.height
                    })
                })
                void transition.finished.then(() => {
                    root.dataset.coverFinished = 'true'
                })
                return transition
            }
        })
        await page.goto('/library')
        await page.getByRole('link', { name: 'View Game 01', exact: true }).click()
        await expect(page.locator('html')).toHaveAttribute('data-cover-finished', 'true')
        const cover = page.locator('img[data-game-cover="landing-0"]')
        const finalSize = await cover.evaluate((image) => {
            const { width, height } = image.getBoundingClientRect()
            return JSON.stringify({ width, height })
        })
        await expect(page.locator('html')).toHaveAttribute('data-snapshot-cover-size', finalSize)
    })
}

test('portrait covers preserve their proportions through navigation and Back', async ({ page }) => {
    await page.addInitScript(() => {
        const startViewTransition = document.startViewTransition.bind(document)
        document.startViewTransition = (update) => {
            const transition = startViewTransition(update)
            document.documentElement.dataset.outgoingCoverCount = String(
                [...document.images].filter((image) =>
                    getComputedStyle(image).viewTransitionName.startsWith('game-cover-')
                ).length
            )
            void transition.ready.then(() => {
                const root = document.documentElement
                const cover = getComputedStyle(
                    root,
                    '::view-transition-group(game-cover-landing-0)'
                )
                const collection = getComputedStyle(
                    root,
                    '::view-transition-group(game-collection)'
                )
                root.dataset.coverAboveCollection = String(
                    Number(cover.zIndex) > Number(collection.zIndex)
                )
                root.dataset.incomingCoverCount = String(
                    [...document.images].filter((image) =>
                        getComputedStyle(image).viewTransitionName.startsWith('game-cover-')
                    ).length
                )
            })
            return transition
        }
    })
    await page.route('**/favicon-32x32.png', (route) =>
        route.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="teal"/></svg>'
        })
    )
    const cover = page.locator('[data-game-cover="landing-0"]')
    async function expectPortraitSnapshot() {
        await expect(cover).toBeVisible()
        await expect
            .poll(() =>
                cover.evaluate((element) => {
                    const style = getComputedStyle(element)
                    return Number.parseFloat(style.width) / Number.parseFloat(style.height)
                })
            )
            .toBeCloseTo(0.75, 2)
    }

    await page.goto('/library')
    await expectPortraitSnapshot()
    await page.getByRole('link', { name: 'View Game 01' }).click()
    await expect(page).toHaveURL(/\/library\/landing-0$/)
    await expectPortraitSnapshot()
    await page.evaluate(() => delete document.documentElement.dataset.coverAboveCollection)
    await page.goBack()
    await expect(page).toHaveURL(/\/library$/)
    await expectPortraitSnapshot()
    await expect(page.locator('html')).toHaveAttribute('data-cover-above-collection', 'true')
    await expect(page.locator('html')).toHaveAttribute('data-outgoing-cover-count', '1')
    await expect(page.locator('html')).toHaveAttribute('data-incoming-cover-count', '1')
})

test('Your games prioritizes overdue turns, recent activity, then newly created waiting games', async ({
    page
}) => {
    const games: Game[] = [
        { ...game('waiting-old', 'Waiting older', true), status: GameStatus.WaitingForPlayers },
        { ...game('turn-recent', 'Your turn recent', true), lastActionAt: new Date('2026-09-08') },
        {
            ...game('started-old', 'Started older', true),
            activePlayerIds: [],
            lastActionAt: new Date('2026-09-02')
        },
        {
            ...game('waiting-new', 'Waiting newer', true),
            status: GameStatus.WaitingToStart,
            createdAt: new Date('2026-09-09')
        },
        { ...game('turn-old', 'Your turn overdue', true), lastActionAt: new Date('2026-09-03') },
        {
            ...game('started-new', 'Started recent', true),
            activePlayerIds: [],
            lastActionAt: new Date('2026-09-07')
        },
        game('turn-no-action', 'Your turn no actions yet', true)
    ]
    await page.route('**/api/v1/games/mine*', (route) =>
        route.fulfill({ json: { payload: { games } } })
    )
    await page.goto('/library/landing-0')
    await expect(
        page.getByRole('region', { name: 'Your games' }).locator('.game-list h1')
    ).toHaveText([
        'Your turn no actions yet',
        'Your turn overdue',
        'Your turn recent',
        'Started recent',
        'Started older',
        'Waiting newer',
        'Waiting older'
    ])
})

test('the All games link restores the scrolled library', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await page.goto('/library')
    const results = page.locator('.library-results')
    await expect(page.getByRole('link', { name: 'View Game 12' })).toBeAttached()
    await results.hover()
    await page.mouse.wheel(0, 5000)
    await expect.poll(() => results.evaluate((element) => element.scrollTop)).toBeGreaterThan(500)
    const position = await results.evaluate((element) => element.scrollTop)
    await page.getByRole('link', { name: 'View Game 12' }).click()
    await expect(page).toHaveURL(/\/library\/landing-11$/)
    await page.getByRole('link', { name: 'All games', exact: true }).click()
    await expect(page).toHaveURL(/\/library$/)
    await expect
        .poll(() => results.evaluate((element) => element.scrollTop))
        .toBeCloseTo(position, 0)
})

test('the library shows its count beside the heading and returns from game details', async ({
    page
}) => {
    await page.goto('/library')
    await expect(page.getByRole('heading', { name: 'What would you like to play?' })).toBeVisible()
    await expect(page.locator('.hero')).toHaveCount(0)
    await expect(page.locator('.game-shelf > li')).toHaveCount(12)
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expect(page.locator('.section-heading .library-note')).toHaveText(
        '12 games in the library'
    )
    await page.getByRole('link', { name: 'View Game 01' }).click()
    await expect(page).toHaveURL(/\/library\/landing-0$/)
    await expect(page.getByRole('heading', { name: 'Game 01', exact: true })).toBeVisible()
    await expect(page.getByText('Example Designer')).toBeVisible()
    await expect(
        page.getByRole('link', { name: 'Example Publisher (opens in a new tab)' })
    ).toHaveAttribute('href', 'https://example.com/game-01')
    await expect(page.getByText('Make every turn count.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Open games' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Tournaments', exact: true })).toBeVisible()
    await page.goBack()
    await expect(page.locator('.game-shelf > li')).toHaveCount(12)
})

test('a publisher that sells the game offers to buy it', async ({ page }) => {
    await page.goto('/library/landing-1')
    await expect(page.locator('.credits.publisher')).toHaveText(
        /^Published by Example Shop\s*·\s*buy it from Example Shop\s*\(opens in a new tab\)$/
    )
    await expect(
        page.getByRole('link', { name: 'buy it from Example Shop (opens in a new tab)' })
    ).toHaveAttribute('href', 'https://example.com/game-02')
})

test.describe('a library series', () => {
    const covers = (page: Page) => page.locator('.cover-cycle .cover')

    test.beforeEach(async ({ page }) => {
        await mockTitles(page, 4)
    })

    async function advanceToSecondCover(page: Page) {
        await expect(async () => {
            await page.clock.runFor(2000)
            await expect(covers(page).nth(1)).toHaveClass(/shown/, { timeout: 100 })
        }).toPass()
    }

    test('takes one tile on the shelf and has its own page', async ({ page }) => {
        await page.goto('/library')
        await expect(page.locator('.game-shelf > li')).toHaveCount(9)
        await expect(page.getByText('12 games in the library')).toBeVisible()
        await expect(page.locator('.game-shelf > li').first()).toContainText('4 games')

        await page.getByRole('link', { name: 'View 18xx, 4 games' }).click()
        await expect(page).toHaveURL(/\/library\/series\/18xx$/)
        await expect(page.getByRole('heading', { name: '18xx', exact: true })).toBeVisible()
        await expect(page.locator('.game-shelf > li')).toHaveCount(4)

        await page.getByRole('link', { name: 'View Game 01' }).click()
        await expect(page).toHaveURL(/\/library\/landing-0$/)
        await page.getByRole('link', { name: '18xx', exact: true }).click()
        await expect(page).toHaveURL(/\/library\/series\/18xx$/)

        await page.getByRole('link', { name: 'All games', exact: true }).click()
        await expect(page).toHaveURL(/\/library$/)
        await expect(page.locator('.game-shelf > li')).toHaveCount(9)
    })

    test('shows one cover at a time, every two seconds, and holds while hovered', async ({
        page
    }) => {
        await page.clock.install()
        await page.goto('/library')
        await expect(covers(page)).toHaveCount(2)
        await expect(covers(page).nth(0)).toHaveClass(/shown/)

        await advanceToSecondCover(page)
        await page.clock.runFor(1900)
        await expect(covers(page).nth(1)).toHaveClass(/shown/)
        await expect(covers(page)).toHaveCount(3)

        const tile = page.getByRole('link', { name: 'View 18xx, 4 games' })
        await tile.hover()
        await page.clock.runFor(10000)
        await expect(covers(page).nth(1)).toHaveClass(/shown/)

        await page.mouse.move(0, 0)
        await expect(async () => {
            await page.clock.runFor(2000)
            await expect(covers(page).nth(1)).not.toHaveClass(/shown/, { timeout: 100 })
        }).toPass()
        await expect(page.locator('.cover-cycle .cover.shown')).toHaveCount(1)
    })

    test('holds one cover still and loads no other with reduced motion', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.clock.install()
        await page.goto('/library')
        await expect(covers(page).nth(0)).toHaveClass(/shown/)
        await page.clock.runFor(10000)
        await expect(covers(page)).toHaveCount(1)
        await expect(covers(page).nth(0)).toHaveClass(/shown/)
    })

    async function expectHeldOnFirstCover(page: Page) {
        await expect(covers(page)).toHaveCount(1)
        await page.clock.runFor(10000)
        await expect(covers(page)).toHaveCount(1)
        await expect(covers(page).nth(0)).toHaveClass(/shown/)
    }

    test('holds its cover while focused', async ({ page }) => {
        await page.clock.install()
        await page.goto('/library')
        await expect(covers(page)).toHaveCount(2)
        await page.getByRole('link', { name: 'View 18xx, 4 games' }).focus()
        await expectHeldOnFirstCover(page)
    })

    test('holds its cover while scrolled out of view', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 500 })
        await page.clock.install()
        await page.goto('/library')
        await expect(covers(page)).toHaveCount(2)
        await page.locator('.library-results').evaluate((results) => {
            results.scrollTop = results.scrollHeight
        })
        await expectHeldOnFirstCover(page)
        await page.locator('.library-results').evaluate((results) => {
            results.scrollTop = 0
        })
        await expect(covers(page)).toHaveCount(2)
    })

    test('holds its cover while the tab is hidden', async ({ page }) => {
        await page.clock.install()
        await page.goto('/library')
        await expect(covers(page)).toHaveCount(2)
        await page.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', {
                configurable: true,
                value: 'hidden'
            })
            document.dispatchEvent(new Event('visibilitychange'))
        })
        await expectHeldOnFirstCover(page)
    })

    test('a failed catalog asks for a refresh instead of saying the series is missing', async ({
        page
    }) => {
        await page.route('**/api/v1/catalog', (route) => route.fulfill({ status: 500 }))
        await page.goto('/library/series/18xx')
        await expect(page.getByRole('status')).toHaveText(
            'The game shelf couldn’t load. Please refresh to try again.'
        )
        await expect(page.getByRole('heading', { name: '18xx', exact: true })).toBeVisible()
    })

    test('a series this player cannot see any of is not found', async ({ page }) => {
        await mockTitles(page)
        await page.goto('/library/series/18xx')
        await expect(page.getByText('This series is not available in the library.')).toBeVisible()
    })

    test('an unknown series is not found', async ({ page }) => {
        await page.goto('/library/series/constructor')
        await expect(page.getByText('This series is not available in the library.')).toBeVisible()
    })
})

test('the game page shows current games, joinable tables and paginated tournaments', async ({
    page
}) => {
    const mine = game('mine', 'Friday game', true)
    const open = game('open', 'Everyone welcome', false)
    await page.route('**/api/v1/games/mine*', (route) =>
        route.fulfill({
            json: {
                payload: {
                    games: [
                        mine,
                        { ...mine, id: 'unrelated', typeId: 'landing-1', name: 'Other title' }
                    ]
                }
            }
        })
    )
    await page.route('**/api/v1/games/open/landing-0', (route) =>
        route.fulfill({ json: { payload: { games: [open] } } })
    )
    await page.route('**/api/v1/tournaments/**', (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(query.get('titleId')).toBe('landing-0')
        if (query.get('scope') === 'mine') {
            return route.fulfill({ json: { status: 'ok', payload: { tournaments: [] } } })
        }
        expect(query.get('scope')).toBe('open')
        return route.fulfill({
            json: {
                status: 'ok',
                payload: query.get('after')
                    ? { tournaments: [tournament('two')] }
                    : { tournaments: [tournament('one')], nextCursor: 'next' }
            }
        })
    })
    await page.goto('/library/landing-0')
    const mySection = page.getByRole('region', { name: 'Your games' })
    const openSection = page.getByRole('region', { name: 'Open games' })
    await expect(mySection.getByText('Friday game')).toBeVisible()
    await expect(mySection.getByText('Other title')).toHaveCount(0)
    await expect(mySection.getByRole('button', { name: 'Enter', exact: true })).toBeVisible()
    await expect(openSection.getByText('Friday game')).toHaveCount(0)
    await expect(openSection.getByRole('button', { name: 'Join', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /Tournament one/ })).toHaveAttribute(
        'href',
        '/tournaments/one'
    )
    await page.getByRole('button', { name: 'More tournaments' }).click()
    await expect(page.getByRole('link', { name: /Tournament two/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'More tournaments' })).toHaveCount(0)
    for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    await page.getByRole('button', { name: 'Start a game', exact: true }).click()
    await expect(
        page.getByRole('dialog').getByPlaceholder('choose a name for your game')
    ).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('each activity section can recover from a request failure', async ({ page }) => {
    let attempts = 0
    await page.route('**/api/v1/games/mine*', (route) => {
        attempts++
        return route.fulfill(
            attempts === 1
                ? { status: 500, json: {} }
                : { json: { payload: { games: [game('mine', 'Recovered game', true)] } } }
        )
    })
    await page.goto('/library/landing-0')
    const section = page.getByRole('region', { name: 'Your games' })
    await expect(section.getByRole('alert')).toContainText('couldn’t load')
    await expect(page.getByText('No tournaments to show for this game right now.')).toBeVisible()
    await section.getByRole('button', { name: 'Try again' }).click()
    await expect(section.getByText('Recovered game')).toBeVisible()
    expect(attempts).toBe(2)
})

function publicGame(id: string, status: GameStatus.Started | GameStatus.Finished): Game {
    return {
        ...game(id, `Public ${id}`, false),
        status,
        players: [
            {
                id: 'seat-1',
                isHuman: true,
                userId: 'other-player',
                name: 'Other player',
                status: PlayerStatus.Joined
            },
            {
                id: 'seat-2',
                isHuman: true,
                userId: 'third-player',
                name: 'Third player',
                status: PlayerStatus.Joined
            }
        ],
        ...(status === GameStatus.Finished
            ? {
                  result: GameResult.Win,
                  winningPlayerIds: ['seat-1'],
                  finishedAt: new Date('2026-09-02')
              }
            : { activePlayerIds: ['seat-1'] })
    }
}

test('public activity tabs preserve pages and switch without requests', async ({ page }) => {
    const inProgress = Array.from({ length: 13 }, (_, index) =>
        publicGame(`playing-${index}`, GameStatus.Started)
    )
    const recentlyFinished = Array.from({ length: 12 }, (_, index) =>
        publicGame(`finished-${index}`, GameStatus.Finished)
    )
    let requests = 0
    await page.route('**/api/v1/games/activity/landing-0', (route) => {
        requests++
        return route.fulfill({
            json: { status: 'ok', payload: { activity: { inProgress, recentlyFinished } } }
        })
    })
    let openRequests = 0
    await page.route('**/api/v1/games/open/landing-0', (route) => {
        openRequests++
        return route.fulfill({
            json: {
                payload: {
                    games: Array.from({ length: 5 }, (_, index) =>
                        game(`open-${index}`, `Open table ${index}`, false)
                    )
                }
            }
        })
    })
    await page.goto('/library/landing-0')
    const openSection = page.getByRole('region', { name: 'Open games' })
    await expect(openSection.locator('.game-list > div')).toHaveCount(4)
    await expect(openSection.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled()
    await openSection.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(openSection.locator('.game-list > div')).toHaveCount(1)
    await expect(openSection.getByText('Open table 4', { exact: true })).toBeVisible()
    await expect(openSection.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
    await expect(openSection.getByRole('button', { name: 'Next', exact: true })).toBeFocused()
    await openSection.getByRole('button', { name: 'Previous', exact: true }).click()
    await expect(openSection.getByText('Open table 0', { exact: true })).toBeVisible()
    await expect(openSection.getByRole('button', { name: 'Previous', exact: true })).toBeFocused()
    await openSection.getByRole('button', { name: 'Previous', exact: true }).press('Enter')
    await expect(openSection.getByText('Open table 0', { exact: true })).toBeVisible()
    expect(openRequests).toBe(1)
    const section = page.getByRole('region', { name: 'Community games' })
    const playingTab = section.getByRole('tab', { name: 'In progress 13' })
    const finishedTab = section.getByRole('tab', { name: 'Recently finished 12' })
    const panel = section.getByRole('tabpanel')

    await expect(playingTab).toHaveAttribute('aria-selected', 'true')
    await expect(panel).toHaveAccessibleName('In progress 13')
    await expect(panel.getByRole('button', { name: 'Watch', exact: true })).toHaveCount(4)
    await expect(panel.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled()
    await panel.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(panel.getByText('Public playing-4', { exact: true })).toBeVisible()
    await expect(panel.getByText('Public playing-0', { exact: true })).toHaveCount(0)
    await panel.getByRole('button', { name: 'Next', exact: true }).click()
    await panel.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(panel.getByRole('button', { name: 'Watch', exact: true })).toHaveCount(1)
    await expect(panel.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
    await panel.getByRole('button', { name: 'Previous', exact: true }).click()
    await expect(panel.getByText('Public playing-8', { exact: true })).toBeVisible()

    await finishedTab.click()
    await expect(panel).toHaveAccessibleName('Recently finished 12')
    await expect(panel.getByRole('button', { name: 'Watch', exact: true })).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Revisit', exact: true })).toHaveCount(4)
    await expect(panel.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled()
    await panel.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(panel.getByText('Public finished-4', { exact: true })).toBeVisible()

    await finishedTab.focus()
    await finishedTab.press('ArrowLeft')
    await expect(playingTab).toBeFocused()
    await expect(panel.getByText('Public playing-8', { exact: true })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Watch', exact: true })).toHaveCount(4)
    await playingTab.press('ArrowRight')
    await expect(finishedTab).toBeFocused()
    await expect(panel.getByText('Public finished-4', { exact: true })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Revisit', exact: true })).toHaveCount(4)
    await finishedTab.press('ArrowRight')
    await expect(playingTab).toBeFocused()
    await playingTab.press('End')
    await expect(finishedTab).toBeFocused()
    await finishedTab.press('Home')
    await expect(playingTab).toBeFocused()

    for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
    const cards = panel.locator('.game-list > div')
    expect((await cards.nth(0).boundingBox())?.y).toBe((await cards.nth(1).boundingBox())?.y)
    await page.setViewportSize({ width: 390, height: 900 })
    expect((await cards.nth(1).boundingBox())?.y).toBeGreaterThan(
        (await cards.nth(0).boundingBox())?.y ?? 0
    )
    expect(requests).toBe(1)
})

for (const count of [5, 9]) {
    test(`open games pagination recovers when the last of ${count} games fills`, async ({
        page
    }) => {
        const games = Array.from({ length: count }, (_, index) =>
            game(`open-${index}`, `Open table ${index}`, false)
        )
        let requests = 0
        await page.route('**/api/v1/games/open/landing-0', (route) => {
            requests++
            return route.fulfill({ json: { payload: { games } } })
        })
        const last = games[count - 1]
        await page.route('**/api/v1/game/join', (route) =>
            route.fulfill({
                json: {
                    payload: {
                        game: {
                            ...last,
                            status: GameStatus.WaitingToStart,
                            players: [
                                last.players[0],
                                {
                                    id: 'seat-2',
                                    isHuman: true,
                                    userId: player.id,
                                    name: player.username,
                                    status: PlayerStatus.Joined
                                }
                            ]
                        }
                    }
                }
            })
        )
        await page.goto('/library/landing-0')
        const section = page.getByRole('region', { name: 'Open games' })
        for (let index = 0; index < Math.floor(count / 4); index++) {
            await section.getByRole('button', { name: 'Next', exact: true }).click()
        }
        await expect(section.getByText(last.name, { exact: true })).toBeVisible()
        await section.getByRole('button', { name: 'Join', exact: true }).click()
        await expect(section.locator('.game-list > div')).toHaveCount(4)
        await expect(section.getByText(`Open table ${count - 5}`, { exact: true })).toBeVisible()
        if (count === 5) {
            await expect(section.getByRole('navigation')).toHaveCount(0)
        } else {
            await section.getByRole('button', { name: 'Previous', exact: true }).click()
            await expect(section.getByText('Open table 0', { exact: true })).toBeVisible()
            await expect(
                section.getByRole('button', { name: 'Previous', exact: true })
            ).toBeDisabled()
        }
        expect(requests).toBe(1)
    })
}

test('joining a table with another open seat preserves its page and position', async ({ page }) => {
    const games = Array.from({ length: 6 }, (_, index) =>
        game(`open-${index}`, `Open table ${index}`, false)
    )
    const target = games[1]
    target.players.push({ id: 'seat-3', isHuman: true, name: '', status: PlayerStatus.Open })
    let requests = 0
    await page.route('**/api/v1/games/open/landing-0', (route) => {
        requests++
        return route.fulfill({ json: { payload: { games } } })
    })
    await page.route('**/api/v1/game/join', (route) =>
        route.fulfill({
            json: {
                payload: {
                    game: {
                        ...target,
                        players: target.players.map((seat) =>
                            seat.id === 'seat-2'
                                ? {
                                      ...seat,
                                      userId: player.id,
                                      name: player.username,
                                      status: PlayerStatus.Joined
                                  }
                                : seat
                        )
                    }
                }
            }
        })
    )
    await page.goto('/library/landing-0')
    const section = page.getByRole('region', { name: 'Open games' })
    const cards = section.locator('.game-list > div')
    await cards.nth(1).getByRole('button', { name: 'Join', exact: true }).click()
    await expect(
        page.getByRole('region', { name: 'Your games' }).getByText(target.name, { exact: true })
    ).toBeVisible()
    await expect(cards.nth(1).getByText(target.name, { exact: true })).toBeVisible()
    await expect(cards.nth(1).getByRole('button', { name: 'Join', exact: true })).toHaveCount(0)
    await expect(cards).toHaveCount(4)
    await section.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(cards).toHaveCount(2)
    await expect(cards.nth(0).getByText('Open table 4', { exact: true })).toBeVisible()
    expect(requests).toBe(1)
})

for (const finishedCount of [0, 1]) {
    test(`public activity defaults correctly with no ongoing games and ${finishedCount} finished`, async ({
        page
    }) => {
        await page.route('**/api/v1/games/activity/landing-0', (route) =>
            route.fulfill({
                json: {
                    status: 'ok',
                    payload: {
                        activity: {
                            inProgress: [],
                            recentlyFinished: Array.from({ length: finishedCount }, (_, index) =>
                                publicGame(`finished-${index}`, GameStatus.Finished)
                            )
                        }
                    }
                }
            })
        )
        await page.goto('/library/landing-0')
        const section = page.getByRole('region', { name: 'Community games' })
        const playingTab = section.getByRole('tab', { name: 'In progress 0' })
        const finishedTab = section.getByRole('tab', { name: `Recently finished ${finishedCount}` })
        await expect(finishedCount ? finishedTab : playingTab).toHaveAttribute(
            'aria-selected',
            'true'
        )
        await playingTab.click()
        await expect(playingTab).toHaveAttribute('aria-selected', 'true')
        await expect(section.getByRole('tabpanel')).toContainText(
            'No public games of this title are being played right now.'
        )
    })
}

test('public activity failures leave the other sections working', async ({ page }) => {
    let attempts = 0
    await page.route('**/api/v1/games/activity/landing-0', (route) => {
        attempts++
        if (attempts === 1)
            return route.fulfill({
                status: 503,
                json: {
                    status: 'error',
                    error: { name: 'TitleActivityUnavailable', message: 'Unavailable' }
                }
            })
        if (attempts === 2) return route.fulfill({ status: 500, json: {} })
        return route.fulfill({
            json: {
                status: 'ok',
                payload: {
                    activity: {
                        inProgress: [publicGame('recovered', GameStatus.Started)],
                        recentlyFinished: []
                    }
                }
            }
        })
    })
    await page.route('**/api/v1/games/open/landing-0', (route) =>
        route.fulfill({ json: { payload: { games: [game('open', 'Everyone welcome', false)] } } })
    )
    await page.goto('/library/landing-0')
    const activity = page.getByRole('region', { name: 'Community games' })

    await expect(activity).toContainText('temporarily unavailable')
    await expect(page.getByRole('region', { name: 'Open games' })).toContainText('Everyone welcome')
    await expect(page.getByText('No tournaments to show for this game right now.')).toBeVisible()

    await activity.getByRole('button', { name: 'Try again' }).click()
    await expect(activity.getByRole('alert')).toContainText('couldn’t load')
    await activity.getByRole('button', { name: 'Try again' }).click()
    await expect(activity.getByText('Public recovered', { exact: true })).toBeVisible()
    await activity.getByRole('tab', { name: 'Recently finished 0' }).click()
    await expect(activity.getByRole('tabpanel')).toContainText(
        'No public games of this title have finished yet.'
    )
    expect(attempts).toBe(3)
})

test('an unanswered public activity request becomes unavailable and can be retried', async ({
    page
}) => {
    let attempts = 0
    await page.route('**/api/v1/games/activity/landing-0', (route) => {
        attempts++
        if (attempts === 1) return
        return route.fulfill({
            json: {
                status: 'ok',
                payload: {
                    activity: {
                        inProgress: [publicGame('recovered', GameStatus.Started)],
                        recentlyFinished: []
                    }
                }
            }
        })
    })
    await page.goto('/library/landing-0')
    const activity = page.getByRole('region', { name: 'Community games' })
    await expect(activity).toContainText('Loading games')
    await expect(page.getByRole('region', { name: 'Open games' })).toContainText(
        'No open tables right now.'
    )
    await expect(activity).toContainText('temporarily unavailable', { timeout: 15_000 })
    expect(attempts).toBe(1)
    await activity.getByRole('button', { name: 'Try again' }).click()
    await expect(activity.getByText('Public recovered', { exact: true })).toBeVisible()
    expect(attempts).toBe(2)
})

test('unavailable and hidden beta titles do not open a game page', async ({ page }) => {
    for (const id of ['missing', 'landing-12']) {
        await page.goto(`/library/${id}`)
        await expect(page.getByText('This game is not available in your library.')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Start a game', exact: true })).toHaveCount(0)
    }
})

for (const { width, reducedMotion } of [390, 768, 1280].flatMap((width) =>
    [false, true].map((reducedMotion) => ({ width, reducedMotion }))
)) {
    test(`login brings the collection up with ${reducedMotion ? 'reduced' : 'normal'} motion at ${width}px`, async ({
        page
    }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' })
        await page.addInitScript(() => {
            const start = document.startViewTransition
            document.startViewTransition = function (update) {
                document.documentElement.dataset.libraryTransitions = 'started'
                return start.call(document, update)
            }
        })
        await page.route('**/api/v1/user/self', (route) => route.fulfill({ json: { payload: {} } }))
        await page.route('**/api/v1/auth/login', (route) =>
            route.fulfill({ json: { payload: { user: player } } })
        )
        await page.route('**/api/v1/games/hasActive', (route) =>
            route.fulfill({ json: { payload: { hasActive: true } } })
        )
        const geometry = () =>
            page.locator('.collection-content').evaluate((element) => {
                const heading = element.querySelector('#games-heading')
                const cover = element.querySelector('.cover-stage')
                if (!heading || !cover) throw new Error('Collection content is missing')
                const style = getComputedStyle(heading)
                return {
                    left: element.getBoundingClientRect().left,
                    width: element.getBoundingClientRect().width,
                    font: style.fontFamily,
                    size: style.fontSize,
                    weight: style.fontWeight,
                    gap: cover.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
                    coverWidth: cover.getBoundingClientRect().width
                }
            })
        await page.goto('/')
        await expect(page.locator('.cover-stage').first()).toBeAttached()
        await page.evaluate(() => document.fonts.ready)
        const before = await geometry()
        await page.getByRole('button', { name: 'Take a seat' }).click()
        await page.getByLabel('Username or email', { exact: true }).fill('Player')
        await page.getByLabel('Password', { exact: true }).fill('a-valid-password')
        await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(page).toHaveURL(/\/library$/)
        await expect(
            page.getByRole('heading', { name: 'What would you like to play?' })
        ).toBeVisible()
        await expect.poll(geometry).toEqual(before)
        expect(await page.evaluate(() => document.documentElement.dataset.libraryTransitions)).toBe(
            reducedMotion ? undefined : 'started'
        )
    })
}

test('a direct game link survives signing in', async ({ page }) => {
    await page.route('**/api/v1/user/self', (route) => route.fulfill({ json: { payload: {} } }))
    await page.route('**/api/v1/auth/login', (route) =>
        route.fulfill({ json: { payload: { user: player } } })
    )
    await page.goto('/library/landing-1')
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('Username or email', { exact: true }).fill('Player')
    await page.getByLabel('Password', { exact: true }).fill('a-valid-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
    await expect(page).toHaveURL(/\/library\/landing-1$/)
    await expect(page.getByRole('heading', { name: 'Game 02', exact: true })).toBeVisible()
})

test('open public games remain visible to owners and joined players', async ({ page }) => {
    const owned = {
        ...game('owned', 'My public table', true),
        status: GameStatus.WaitingForPlayers
    }
    const joined = {
        ...owned,
        id: 'joined',
        name: 'A table I joined',
        ownerId: 'other-player'
    }
    await page.route('**/api/v1/games/mine*', (route) =>
        route.fulfill({ json: { payload: { games: [owned, joined] } } })
    )
    await page.route('**/api/v1/games/open/landing-0', (route) =>
        route.fulfill({ json: { payload: { games: [owned, joined] } } })
    )
    await page.goto('/library/landing-0')
    for (const name of ['Your games', 'Open games']) {
        const section = page.getByRole('region', { name })
        await expect(section.getByText(owned.name, { exact: true })).toBeVisible()
        await expect(section.getByText(joined.name, { exact: true })).toBeVisible()
        await expect(section.getByRole('button', { name: 'Join', exact: true })).toHaveCount(0)
    }
})

test('joining an open game moves it into your games on the same page', async ({ page }) => {
    const open = game('join-me', 'Take a seat', false)
    await page.route('**/api/v1/games/open/landing-0', (route) =>
        route.fulfill({ json: { payload: { games: [open] } } })
    )
    await page.route('**/api/v1/game/join', (route) => {
        expect(route.request().postDataJSON()).toEqual({ gameId: open.id })
        return route.fulfill({
            json: {
                payload: {
                    game: {
                        ...open,
                        status: GameStatus.WaitingToStart,
                        players: [
                            open.players[0],
                            {
                                id: 'seat-2',
                                isHuman: true,
                                userId: player.id,
                                name: 'Player',
                                status: PlayerStatus.Joined
                            }
                        ]
                    }
                }
            }
        })
    })
    await page.goto('/library/landing-0')
    const openSection = page.getByRole('region', { name: 'Open games' })
    await openSection.getByRole('button', { name: 'Join', exact: true }).click()
    await expect(
        page.getByRole('region', { name: 'Your games' }).getByText('Take a seat', { exact: true })
    ).toBeVisible()
    await expect(openSection.getByText('Take a seat', { exact: true })).toHaveCount(0)
    await expect(page).toHaveURL(/\/library\/landing-0$/)
})

test('creating a game refreshes the game page without sending you away', async ({ page }) => {
    let created = false
    const newGame = {
        ...game('created', 'A new table', true),
        status: GameStatus.WaitingForPlayers
    }
    await page.route('**/api/v1/games/mine*', (route) =>
        route.fulfill({ json: { payload: { games: created ? [newGame] : [] } } })
    )
    await page.route('**/api/v1/games/open/landing-0', (route) =>
        route.fulfill({ json: { payload: { games: created ? [newGame] : [] } } })
    )
    await page.route('**/api/v1/game/landing-0/create', (route) => {
        const request = route.request().postDataJSON()
        expect(request.game.typeId).toBe('landing-0')
        expect(request.game.name).toBe('A new table')
        created = true
        return route.fulfill({ json: { payload: { game: newGame } } })
    })
    await page.goto('/library/landing-0')
    await page.getByRole('button', { name: 'Start a game', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByPlaceholder('choose a name for your game').fill('A new table')
    await dialog.getByText('Public', { exact: true }).click()
    await dialog.getByRole('button', { name: 'Create Game', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
        page.getByRole('region', { name: 'Your games' }).getByText('A new table', { exact: true })
    ).toBeVisible()
    await expect(
        page.getByRole('region', { name: 'Open games' }).getByText('A new table', { exact: true })
    ).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Game created')
    await expect(page).toHaveURL(/\/library\/landing-0$/)
})

test('title tournaments show your ongoing events before open events and link to a filtered list', async ({
    page
}) => {
    const active: Tournament = {
        ...tournament('active'),
        status: 'inProgress',
        entrants: [{ userId: player.id, joinedAt: 1 }]
    }
    const locked: Tournament = {
        ...tournament('locked'),
        status: 'locked',
        entrants: active.entrants
    }
    const finished: Tournament = {
        ...tournament('finished'),
        status: 'finished',
        entrants: active.entrants
    }
    const joined: Tournament = { ...tournament('joined'), entrants: active.entrants }
    await page.route('**/api/v1/tournaments/**', (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(query.get('titleId')).toBe('landing-0')
        const mine = query.get('scope') === 'mine'
        const payload = mine
            ? query.get('after')
                ? { tournaments: [active, locked] }
                : { tournaments: [finished, joined], nextCursor: 'mine-next' }
            : query.get('after')
              ? { tournaments: [tournament('later')] }
              : { tournaments: [joined, tournament('open')], nextCursor: 'open-next' }
        return route.fulfill({ json: { status: 'ok', payload } })
    })
    await page.goto('/library/landing-0')
    const section = page.getByRole('region', { name: 'Tournaments', exact: true })
    await expect(section.locator('h3')).toHaveText([
        'Tournament active',
        'Tournament locked',
        'Tournament joined',
        'Tournament open'
    ])
    await expect(section.getByText('0 games finished')).toBeVisible()
    await expect(section.getByText('Tournament finished', { exact: true })).toHaveCount(0)
    await section.getByRole('button', { name: 'More tournaments' }).click()
    await expect(section.locator('h3')).toHaveText([
        'Tournament active',
        'Tournament locked',
        'Tournament joined',
        'Tournament open',
        'Tournament later'
    ])
    await section.getByRole('link', { name: 'View all tournaments' }).click()
    await expect(page).toHaveURL(/\/tournaments\?titleId=landing-0$/)
    await expect(page.locator('#tournament-game-filter')).toContainText('Game 01')
    await page.getByRole('tab', { name: 'Open', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Tournament open', exact: true })).toBeVisible()
    await expect(page.locator('#tournament-game-filter')).toContainText('Game 01')
})

test('a filtered tournaments link keeps its game when defaulting from empty Mine to Open', async ({
    page
}) => {
    await page.route('**/api/v1/tournaments/**', (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(query.get('titleId')).toBe('landing-0')
        return route.fulfill({
            json: {
                status: 'ok',
                payload: {
                    tournaments: query.get('scope') === 'mine' ? [] : [tournament('open')]
                }
            }
        })
    })
    await page.goto('/tournaments?titleId=landing-0')
    await expect(page.getByRole('tab', { name: 'Open', exact: true })).toHaveAttribute(
        'aria-selected',
        'true'
    )
    await expect(page.locator('#tournament-game-filter')).toContainText('Game 01')
    await expect(page.getByRole('heading', { name: 'Tournament open', exact: true })).toBeVisible()
})

for (const path of ['/library/landing-0', '/dashboard']) {
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        test(`pending invitations move down after joining with ${reducedMotion} motion on ${path}`, async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion })
            await page.addInitScript(() => {
                const animate = Element.prototype.animate
                Element.prototype.animate = function (keyframes, options) {
                    const animation = animate.call(this, keyframes, options)
                    const duration = typeof options === 'number' ? options : options?.duration
                    if (this.querySelector('h1') && typeof duration === 'number' && duration > 0) {
                        document.documentElement.dataset.listAnimated = 'true'
                    }
                    return animation
                }
            })
            const invitation = game('invitation', 'Invitation', false)
            invitation.createdAt = new Date('2026-09-02')
            invitation.players[1] = {
                id: 'invitee',
                isHuman: true,
                userId: player.id,
                name: 'Player',
                status: PlayerStatus.Reserved
            }
            const accepted: Game = {
                ...invitation,
                status: GameStatus.WaitingToStart,
                players: invitation.players.map((seat) =>
                    seat.userId === player.id ? { ...seat, status: PlayerStatus.Joined } : seat
                )
            }
            const games: Game[] = [
                {
                    ...game('joined-waiting', 'Joined waiting', true),
                    status: GameStatus.WaitingToStart,
                    createdAt: new Date('2026-09-09')
                },
                game('turn', 'Your turn', true),
                invitation,
                { ...game('started', 'Started', true), activePlayerIds: [] }
            ]
            await page.route('**/api/v1/games/mine*', (route) =>
                route.fulfill({ json: { payload: { games } } })
            )
            await page.route('**/api/v1/game/join', (route) => {
                expect(route.request().postDataJSON()).toEqual({ gameId: invitation.id })
                return route.fulfill({ json: { payload: { game: accepted } } })
            })
            await page.goto(path)
            const titles =
                path === '/dashboard'
                    ? page.locator('.dashboard-game-list h1')
                    : page.getByRole('region', { name: 'Your games' }).locator('.game-list h1')
            await expect(titles).toHaveText(
                path === '/dashboard'
                    ? ['Invitation', 'Your turn', 'Started', 'Joined waiting']
                    : ['Invitation', 'Your turn', 'Started', 'Joined waiting']
            )
            await page.getByRole('button', { name: 'Join', exact: true }).click()
            await expect(titles).toHaveText([
                'Your turn',
                'Started',
                'Joined waiting',
                'Invitation'
            ])
            if (reducedMotion === 'reduce') {
                await expect(page.locator('html')).not.toHaveAttribute('data-list-animated', 'true')
            } else {
                await expect(page.locator('html')).toHaveAttribute('data-list-animated', 'true')
            }
        })
    }
}
