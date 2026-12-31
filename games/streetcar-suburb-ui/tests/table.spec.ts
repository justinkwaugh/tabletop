import { expect, test, type Locator, type Page } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import {
    actionCount,
    createGame,
    expectNoErrors,
    openScenario,
    press,
    settle,
    undoButton,
    watchErrors
} from './harness.js'

test.use({ reducedMotion: 'reduce' })

test.beforeEach(({ page }) => watchErrors(page))
test.afterEach(({ page }) => expectNoErrors(page))

const LINE = /^Lay a line along /

function activePlayer(page: Page) {
    return page.evaluate(() => window.streetcarSession.gameState.activePlayerIds[0])
}

function buildings(page: Page) {
    return page.evaluate(() => window.streetcarSession.gameState.board.buildings.length)
}

// The view menu's switch to the other set of pieces, named for the set it shows.
function otherPieces(page: Page) {
    return page.getByRole('menuitem')
}

async function pressFirst(page: Page, name: RegExp) {
    await settle(page)
    await page.getByRole('button', { name }).first().press('Enter')
    await settle(page)
}

test('the opening turn lays two lines, and Undo takes them back one at a time', async ({
    page
}) => {
    await createGame(page)
    const opener = await activePlayer(page)
    await expect(page.getByRole('button', { name: /^Take the house/ })).toHaveCount(0)
    await pressFirst(page, LINE)
    await expect.poll(() => actionCount(page)).toBe(1)
    await pressFirst(page, LINE)
    await expect.poll(() => actionCount(page)).toBe(2)
    expect(await activePlayer(page)).not.toBe(opener)

    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(1)
    await undoButton(page).click()
    await expect.poll(() => actionCount(page)).toBe(0)
    expect(await activePlayer(page)).toBe(opener)
})

test('Restart turn takes back the whole turn, and Redo plays it again', async ({ page }) => {
    await openScenario(page, 'Building boom')
    const start = await actionCount(page)
    await pressFirst(page, LINE)
    await expect(page.getByRole('button', { name: 'Restart turn' })).toHaveCount(0)
    await pressFirst(page, LINE)
    await expect.poll(() => actionCount(page)).toBe(start + 2)

    await page.getByRole('button', { name: 'Restart turn' }).click()
    await expect(page.getByText('Restart your turn?')).toBeVisible()
    await page.getByRole('button', { name: 'Restart turn' }).last().click()
    await expect.poll(() => actionCount(page)).toBe(start)
    await settle(page)
    const redo = page.getByRole('button', { name: 'Redo', exact: true })
    await redo.click()
    await expect.poll(() => actionCount(page)).toBe(start + 1)
    await settle(page)
    await redo.click()
    await expect.poll(() => actionCount(page)).toBe(start + 2)
    await expect(redo).toBeDisabled()

    // The list reaches past the last move.
    await settle(page)
    await undoButton(page).click({ button: 'right' })
    await page.getByRole('button', { name: /laid/ }).nth(1).click()
    await expect.poll(() => actionCount(page)).toBe(start)
})

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('the points strip shows the totals and turns to the players’ cards', async ({ page }) => {
        await openScenario(page, 'Finished game')
        const chip = page.getByRole('button', { name: 'Bob: 83 points. Show the players' })
        await expect(chip).toBeInViewport()
        await expect(page.locator('.card').first()).not.toBeInViewport()
        await chip.tap()
        await expect(page.locator('.card').first()).toBeInViewport({ ratio: 1 })
    })

    // Touch events as a browser sends them for one finger, pressed at the target's middle.
    async function hold(page: Page, name: string, time: number) {
        const box = await page.getByRole('button', { name, exact: true }).boundingBox()
        assertExists(box, `${name} is on the board`)
        const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        const finger = (type: string) =>
            page.evaluate(
                ({ type, at }) => {
                    const target = document.elementFromPoint(at.x, at.y)
                    const init = { clientX: at.x, clientY: at.y, pointerType: 'touch' }
                    const send = (event: string, bubbles = true) =>
                        target?.dispatchEvent(
                            new PointerEvent(event, {
                                ...init,
                                bubbles,
                                cancelable: true,
                                isPrimary: true
                            })
                        )
                    if (type === 'down') {
                        send('pointerenter', false)
                        send('pointerdown')
                    } else {
                        send('pointerup')
                        send('pointerleave', false)
                        send('click')
                    }
                },
                { type, at }
            )
        await finger('down')
        await page.waitForTimeout(time)
        return { lift: () => finger('up') }
    }

    test('a tap on a house shows what taking it would do, and a second takes it', async ({
        page
    }) => {
        await openScenario(page, 'Building boom')
        const count = await actionCount(page)
        const { built, settled } = await page.evaluate(() => {
            const session = window.streetcarSession
            const previews = [...session.removableCells].map((cell) => session.previewRemoval(cell))
            const most = previews.find((preview) => preview?.built.length === 3)
            return { built: most?.built.length ?? 0, settled: most?.settled.length ?? 0 }
        })
        expect(settled).toBeGreaterThan(0)
        const ghosts = page.locator('svg.board .ghost')
        const prompt = page.getByText('Tap the house again to take it')
        const tap = async (name: string) => {
            await settle(page)
            const finger = await hold(page, name, 50)
            await finger.lift()
        }

        await tap('Take the house on F5')
        await expect(ghosts).toHaveCount(built + settled)
        await expect(prompt).toBeVisible()
        await undoButton(page).tap()
        await expect(ghosts).toHaveCount(0)
        await expect(prompt).toBeHidden()

        await tap('Take the house on F5')
        await tap('Take the house on A8')
        await expect(prompt).toBeVisible()
        await expect(ghosts).not.toHaveCount(built + settled)
        await page.locator('.plate-under').dispatchEvent('click')
        await expect(prompt).toBeHidden()
        expect(await actionCount(page)).toBe(count)

        await tap('Take the house on F5')
        await tap('Take the house on F5')
        await expect.poll(() => actionCount(page)).toBe(count + 1)
    })

    test('a finger held on a street or a house shows what it would do, and chooses nothing', async ({
        page
    }) => {
        await openScenario(page, 'Building boom')
        const count = await actionCount(page)
        const ghosts = page.locator('svg.board .ghost')
        const line = page.locator('svg.board .line-preview')

        const name = await page
            .getByRole('button', { name: LINE })
            .first()
            .getAttribute('aria-label')
        assertExists(name, 'A street is offered')
        const street = await hold(page, name, 500)
        await expect(line).toHaveCount(1)
        await street.lift()
        await expect(line).toHaveCount(0)

        // The house's preview stays once the finger is off the board, for a tap to take it.
        const house = await hold(page, 'Take the house on F5', 500)
        await expect(ghosts).not.toHaveCount(0)
        await house.lift()
        await expect(page.getByText('Tap the house again to take it')).toBeVisible()
        await expect(ghosts).not.toHaveCount(0)
        await settle(page)
        expect(await actionCount(page)).toBe(count)
    })

    test('a turn replayed from the history turns to the board', async ({ page }) => {
        await openScenario(page, 'Midgame')
        await page.getByRole('button', { name: 'Show the players' }).first().tap()
        await page.getByRole('tab', { name: 'History' }).tap()
        const board = page.locator('.plate-under')
        await expect(board).not.toBeInViewport({ ratio: 0.5 })
        await page.getByTitle('Replay on the board').nth(2).tap()
        await expect(board).toBeInViewport({ ratio: 1 })
        await expect
            .poll(() => page.evaluate(() => window.streetcarSession.isViewingHistory))
            .toBe(false)
        await expect(board).toBeInViewport({ ratio: 1 })
    })
})

for (const [width, height] of [
    [844, 390],
    [667, 331]
] as const) {
    test.describe(`on a phone held sideways, ${width} × ${height}`, () => {
        test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })

        test('the board takes the full height, the turn card and controls beside it', async ({
            page
        }) => {
            await openScenario(page, 'Town underway')
            const boxOf = async (target: Locator) => {
                const box = await target.boundingBox()
                assertExists(box, 'It is on the page')
                return box
            }
            for (const full of [false, true]) {
                if (full) await page.getByRole('button', { name: 'Enter full screen' }).tap()
                await settle(page)
                const room = full ? height : height - (await boxOf(page.locator('.board-side'))).y
                // The board is fitted a moment after its room changes.
                await expect
                    .poll(async () => (await boxOf(page.locator('.plate-under'))).height)
                    .toBeGreaterThan(room * 0.7)
                const plate = await boxOf(page.locator('.plate-under'))
                const card = await boxOf(page.locator('.turn-card'))
                expect(card.x).toBeGreaterThan(plate.x + plate.width)
                for (const name of ['Zoom in', 'Zoom out', /^(Enter|Exit) full screen$/]) {
                    const button = await boxOf(page.getByRole('button', { name }))
                    expect(button.x).toBeGreaterThan(plate.x + plate.width)
                    expect(button.y).toBeGreaterThan(card.y + card.height)
                    expect(button.y + button.height).toBeLessThanOrEqual(height)
                }
            }
        })
    })
}

test('taking a house raises the buildings round it', async ({ page }) => {
    await openScenario(page, 'Building boom')
    const before = await buildings(page)
    await press(page, 'Take the house on F5')
    await settle(page)
    expect(await buildings(page)).toBe(before + 3)
    await expect(page.getByText('Choose two streets that meet')).toBeVisible()
    await undoButton(page).click()
    await expect.poll(() => buildings(page)).toBe(before)
})

test('a line with nowhere to go on is the only line of the turn', async ({ page }) => {
    await openScenario(page, 'Dead end')
    await press(page, 'Lay a line along B1W')
    await settle(page)
    await expect(page.getByRole('button', { name: LINE })).toHaveCount(0)
    await expect(page.getByText('Choose a house not beside a building')).toBeVisible()
})

test('taking the last free house ends the game', async ({ page }) => {
    await openScenario(page, 'Last house')
    await pressFirst(page, LINE)
    await pressFirst(page, LINE)
    await press(page, 'Take the house on H1')
    await settle(page)
    await expect(page.locator('.turn-card').getByText('End of game')).toBeVisible()
    await expect(page.getByText(/ wins$|^A draw$/)).toBeVisible()
})

test('a tap on the middle of a street or a lot reaches it', async ({ page }) => {
    await openScenario(page, 'Midgame')
    for (const name of [LINE, /^Take the house/]) {
        const target = page.getByRole('button', { name }).nth(3)
        const box = await target.boundingBox()
        expect(box).not.toBeNull()
        if (box === null) return
        const label = await target.getAttribute('aria-label')
        const hit = await page.evaluate(
            ({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('aria-label'),
            { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        )
        expect(hit).toBe(label)
        const count = await actionCount(page)
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await settle(page)
        expect(await actionCount(page)).toBe(count + 1)
    }
})

test('the board draws in every style and view', async ({ page }) => {
    await openScenario(page, 'Midgame')
    for (const style of ['abstract', 'town'] as const) {
        for (let turn = 0; turn < 2; turn++) {
            await page.evaluate((style) => {
                const session = window.streetcarSession
                session.setBoardStyle(style)
                session.toggleTopDownView()
            }, style)
            await expect(page.getByRole('group', { name: 'Streetcar Suburb board' })).toBeVisible()
        }
    }
    await expect(page.locator('svg.board [data-look^="building-"]').first()).toBeVisible()
})

// A phone can leave an image blank when its picture is changed under it, as it once was when both
// styles' pictures were already decoded: so the board has shown both before the switch under test.
test('switching the board’s style draws the pieces in new images', async ({ page }) => {
    await openScenario(page, 'Midgame')
    const toggle = async (shown: string) => {
        await page.getByRole('button', { name: 'View options' }).click()
        await otherPieces(page).click()
        await page.keyboard.press('Escape')
        await expect(page.locator(`svg.board [data-look^="${shown}-"]`).first()).toBeAttached()
    }
    await toggle('house')
    await toggle('disc')
    await page
        .locator('svg.board image')
        .evaluateAll((all) => all.forEach((image) => image.setAttribute('data-old', '')))
    await toggle('house')
    await expect(page.locator('svg.board image[data-old]')).toHaveCount(0)
})

// Safari can miss painting a new image once it is decoded, until its group is moved: the board's own
// picture as much as the pieces', or only what lies under the pieces is painted.
test('switching the board’s style redraws the ground and the pieces', async ({ page }) => {
    await openScenario(page, 'Midgame')
    await page.locator('svg.board').evaluate((board) => {
        const moved = new Set<string>()
        Reflect.set(window, 'movedGroups', moved)
        new MutationObserver((changes) => {
            for (const { target } of changes) {
                if (target instanceof SVGGElement && target.hasAttribute('transform')) {
                    for (const name of ['ground', 'pieces']) {
                        if (target.classList.contains(name)) moved.add(name)
                    }
                }
            }
        }).observe(board, { subtree: true, attributeFilter: ['transform'] })
    })
    const movedGroups = () =>
        page.evaluate(() => {
            const moved: unknown = Reflect.get(window, 'movedGroups')
            return moved instanceof Set ? [...moved].sort() : []
        })
    await page.waitForTimeout(1000)
    for (const choice of [
        otherPieces(page),
        page.getByRole('menuitemcheckbox', { name: 'Top-down view' })
    ]) {
        await page.evaluate(() => {
            const moved: unknown = Reflect.get(window, 'movedGroups')
            if (moved instanceof Set) moved.clear()
        })
        await page.getByRole('button', { name: 'View options' }).click()
        await choice.click()
        await page.keyboard.press('Escape')
        await expect.poll(movedGroups).toEqual(['ground', 'pieces'])
    }
})

test('the lines behind buildings show through them where the view menu says so', async ({
    page
}) => {
    await openScenario(page, 'Finished game')
    const choice = (name: string) => page.getByRole('menuitemcheckbox', { name })
    const through = page.locator('svg.board .through')
    await page.getByRole('button', { name: 'View options' }).click()
    await otherPieces(page).click()
    await expect(page.locator('svg.board [data-look^="building-"]').first()).toBeAttached()
    await expect(choice('Lines through buildings')).not.toBeChecked()
    await expect(through).toHaveCount(0)
    await choice('Lines through buildings').click()
    await expect(through.first()).toBeAttached()
    // The menu offers it neither from above nor among cubes in pyramids, so nothing shows there.
    await choice('Top-down view').click()
    await expect(through).toHaveCount(0)
    await choice('Top-down view').click()
    await expect(through.first()).toBeAttached()
    await otherPieces(page).click()
    await choice('Cubes in pyramids').click()
    await expect(page.locator('svg.board [data-look^="pyramid-"]').first()).toBeAttached()
    await expect(through).toHaveCount(0)
})

test('the view menu stands three cubes in a pyramid or one on another', async ({ page }) => {
    await openScenario(page, 'Finished game')
    const choice = (name: string) => page.getByRole('menuitemcheckbox', { name })
    const pyramids = page.locator('svg.board [data-look^="pyramid-"]')
    await expect(page.locator('svg.board [data-look^="stack-"]').first()).toBeAttached()
    await expect(pyramids).toHaveCount(0)
    await page.getByRole('button', { name: 'View options' }).click()
    await expect(choice('Cubes in pyramids')).not.toBeChecked()
    await choice('Cubes in pyramids').click()
    await expect(pyramids.first()).toBeAttached()
    await choice('Cubes in pyramids').click()
    await expect(pyramids).toHaveCount(0)
    await otherPieces(page).click()
    await expect(choice('Cubes in pyramids')).toHaveCount(0)
})

test('cubes seen top-down carry their numbers until the view menu says not', async ({ page }) => {
    await openScenario(page, 'Finished game')
    const choice = (name: string) => page.getByRole('menuitemcheckbox', { name })
    const numbers = page.locator('svg.board .count')
    const buildings = await page.evaluate(
        () => window.streetcarSession.gameState.board.buildings.length
    )
    await page.getByRole('button', { name: 'View options' }).click()
    await expect(choice('Numbers on buildings')).toHaveCount(0)
    await choice('Top-down view').click()
    await expect(choice('Numbers on buildings')).toBeChecked()
    await expect(numbers).toHaveCount(buildings)
    await choice('Numbers on buildings').click()
    await expect(numbers).toHaveCount(0)
    await otherPieces(page).click()
    await expect(choice('Numbers on buildings')).toHaveCount(0)
})

test('the view menu names the other pieces and lists what belongs to the view', async ({
    page
}) => {
    await openScenario(page, 'Finished game')
    await page.getByRole('button', { name: 'View options' }).click()
    const listed = page.locator('[role=menu] > button')
    const topDown = page.getByRole('menuitemcheckbox', { name: 'Top-down view' })
    const [lines, pyramids, numbers] = [
        'Lines through buildings',
        'Cubes in pyramids',
        'Numbers on buildings'
    ]
    await expect(listed).toHaveText(['Town', 'Top-down view', lines, pyramids, 'Coordinates'])
    await page.getByRole('menuitemcheckbox', { name: pyramids }).click()
    await expect(listed).toHaveText(['Town', 'Top-down view', pyramids, 'Coordinates'])
    await topDown.click()
    await expect(listed).toHaveText(['Town', 'Top-down view', pyramids, numbers, 'Coordinates'])
    await otherPieces(page).click()
    await expect(listed).toHaveText(['Discs and cubes', 'Top-down view', 'Coordinates'])
    await topDown.click()
    await expect(listed).toHaveText(['Discs and cubes', 'Top-down view', lines, 'Coordinates'])
})
