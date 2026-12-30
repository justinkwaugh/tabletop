import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf, wholeLog } from './helpers.js'
import { stepBack, ZoomRow } from './locators.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const Mark = '[data-step-mark]'
const Marks = `[data-board-surface] :is(${Mark}, [data-step-arrow], [data-step-gone])`
/** In px. */
const Lines = { ring: 4, arrow: 3, slack: 0.6, least: 2 }
const Desks: readonly Width[] = ['desk']
const Phones: readonly Width[] = ['phone', 'sideways']

declare global {
    interface Window {
        feudumMarkFrames?: { replaying: boolean; marks: number }[]
    }
}

interface Marked {
    readonly kind: string | undefined
    readonly said: readonly string[]
    readonly ringed: readonly (string | null)[]
    readonly arrows: number
    readonly gone: number
    /** In px. */
    readonly rings: readonly number[]
    readonly shafts: readonly number[]
    readonly covering: number
    readonly pressable: number
}

async function marksAt(table: ScenarioTable): Promise<Marked> {
    await table.settled()
    await table.boardAtRest()
    return table.page.evaluate(
        ({ marks, zoomRow }) => {
            const surface = document.querySelector('svg[data-board-surface]')
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            if (!(surface instanceof SVGSVGElement) || !view) {
                throw new Error('The table draws its board')
            }
            const pixel = surface.getBoundingClientRect().width / surface.viewBox.baseVal.width
            const width = (line: Element) =>
                Number.parseFloat(line.getAttribute('stroke-width') ?? '') * pixel
            const all = (selector: string) => [...surface.querySelectorAll(selector)]
            const drawn = [...document.querySelectorAll(marks)]
            const over = [zoomRow, '[data-step-place]', '[data-plate-place]'].flatMap((each) =>
                [...document.querySelectorAll(each)].map((one) => one.getBoundingClientRect())
            )
            const covering = drawn.filter((mark) => {
                const { left, right, top, bottom } = mark.getBoundingClientRect()
                // The view cuts what stands past its edges.
                const box = {
                    left: Math.max(left, view.left),
                    right: Math.min(right, view.right),
                    top: Math.max(top, view.top),
                    bottom: Math.min(bottom, view.bottom)
                }
                return over.some(
                    (other) =>
                        Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1 &&
                        Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1
                )
            })
            const { stepPicture, currentAction } = window.feudumSession
            return {
                kind: currentAction?.type,
                said: stepPicture?.spaces ?? [],
                ringed: all('[data-step-mark]').map((mark) => mark.getAttribute('data-step-mark')),
                arrows: all('[data-step-arrow]').length,
                gone: all('[data-gone]').length,
                rings: all('[data-mark-line]').map(width),
                shafts: all('[data-arrow-line]').map(width),
                covering: covering.length,
                pressable: drawn.filter((mark) => getComputedStyle(mark).pointerEvents !== 'none')
                    .length
            }
        },
        { marks: Marks, zoomRow: ZoomRow }
    )
}

const goTo = (table: ScenarioTable, index: number) =>
    table.page.evaluate(
        (at) => window.feudumSession.history.goToActionIndex(at, { exact: true }),
        index
    )

const lastOf = (table: ScenarioTable, ...types: readonly ActionType[]) =>
    table.page.evaluate(
        (types) =>
            types.flatMap((type) => {
                const at = window.feudumSession.actions.findLastIndex(
                    (action) => action.type === type
                )
                return at < 0 ? [] : [at]
            }),
        types
    )

const OnTheMap = [
    ActionType.Move,
    ActionType.Influence,
    ActionType.Improve,
    ActionType.TendLandscape,
    ActionType.Migrate,
    ActionType.Harvest,
    ActionType.CommitAttack,
    ActionType.Nourish,
    ActionType.PlaceVessel,
    ActionType.BeginDawn
]

scenario(
    'S61 R-X.2 stepped back, each space the step’s rows draw has one ring, a move its arrow, its lines as thick at every scale; none on the live table or after leaving',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await expect(page.locator(Marks)).toHaveCount(0)
        const steps = await lastOf(table, ...OnTheMap)
        expect(steps.length).toBeGreaterThan(6)
        const seen: Marked[] = []
        for (const at of steps) {
            await goTo(table, at)
            seen.push(await marksAt(table))
        }
        for (const step of seen) {
            expect(step.ringed.toSorted(), step.kind).toEqual(step.said.toSorted())
            expect(step.arrows > 0, step.kind).toBe(step.kind === ActionType.Move)
            for (const [lines, wide] of [
                [step.rings, Lines.ring],
                [step.shafts, Lines.arrow]
            ] as const) {
                for (const line of lines) {
                    expect(line, step.kind).toBeGreaterThanOrEqual(Lines.least)
                    expect(Math.abs(line - wide), step.kind).toBeLessThan(Lines.slack)
                }
            }
            expect(step.covering, step.kind).toBe(0)
            expect(step.pressable, step.kind).toBe(0)
        }
        expect(seen.some(({ ringed }) => ringed.length > 1)).toBe(true)
        const fight = seen.find(({ kind }) => kind === ActionType.CommitAttack)
        expect(fight?.ringed).toHaveLength(1)

        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await table.settled()
        await expect(page.locator(Marks)).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

async function mapTo(table: ScenarioTable, side: 'left' | 'right') {
    const surface = table.page.locator('[data-board-surface]')
    const { width } = await boxOf(table.page.locator('[data-board-view]'))
    const across = (side === 'left' ? 0.8 : -0.8) * width
    for (let pans = 0; pans < 8; pans += 1) {
        const { x } = await boxOf(surface)
        await table.touchPan(across, 0)
        if (Math.abs((await boxOf(surface)).x - x) < 1) {
            return
        }
    }
}

for (const [name, size, widths] of [
    ['a phone', undefined, Phones],
    ['a narrow phone held sideways', { width: 667, height: 375 }, ['sideways']]
] as const) {
    scenario(
        `S61 R-4.10.1 on ${name}, one, two and four pawns gone from a space come whole into view with it, from whichever side the map slides`,
        'nourish-starved',
        async (table) => {
            const { page } = table
            if (size) {
                await page.setViewportSize(size)
                await table.settled()
            }
            const steps = await page.evaluate(() =>
                window.feudumSession.actions.flatMap(({ type }, index) =>
                    type === 'Nourish' || type === 'NourishPawns' ? [index] : []
                )
            )
            const seen = new Set<string>()
            for (const at of steps) {
                for (const side of ['left', 'right'] as const) {
                    await goTo(table, at - 1)
                    await table.settled()
                    await table.boardAtRest()
                    await mapTo(table, side)
                    const before = await boxOf(page.locator('[data-board-surface]'))
                    await goTo(table, at)
                    await marksAt(table)
                    const after = await boxOf(page.locator('[data-board-surface]'))
                    const view = await boxOf(page.locator('[data-board-view]'))
                    const row = await boxOf(page.locator(ZoomRow))
                    const left = page.locator('[data-step-gone]')
                    const parts = left.locator('[data-gone], [data-gone] path, :scope > g')
                    const which = `step ${at} from the ${side}`
                    expect(await parts.count(), which).toBeGreaterThan(0)
                    for (const part of await parts.all()) {
                        const box = await boxOf(part)
                        expect(box.x, which).toBeGreaterThanOrEqual(view.x)
                        expect(box.y, which).toBeGreaterThanOrEqual(view.y)
                        expect(box.x + box.width, which).toBeLessThanOrEqual(view.x + view.width)
                        expect(box.y + box.height, which).toBeLessThanOrEqual(view.y + view.height)
                        const clear =
                            box.x >= row.x + row.width ||
                            box.x + box.width <= row.x ||
                            box.y >= row.y + row.height ||
                            box.y + box.height <= row.y
                        expect(clear, `${which}: off the zoom row`).toBe(true)
                    }
                    const drawn = await left.locator('[data-gone]').count()
                    const more = (await left.locator('text').allTextContents()).join('')
                    const slid = Math.abs(after.x - before.x) > 1
                    seen.add(`${drawn}${more} ${slid ? side : 'still'}`)
                }
            }
            for (const count of ['1', '2', '3+1']) {
                expect(
                    [...seen].some((one) => one.startsWith(`${count} `)),
                    count
                ).toBe(true)
            }
            expect([...seen].some((one) => one.endsWith('left'))).toBe(true)
            expect([...seen].some((one) => one.endsWith('right'))).toBe(true)
        },
        widths
    )
}

scenario(
    'S61 a press on a ringed space opens its glass, as on any other',
    'log-whole-game',
    async (table) => {
        const [at] = await lastOf(table, ActionType.Move)
        await goTo(table, at)
        const { ringed } = await marksAt(table)
        const place = table.page.locator(`[data-board-surface] [data-open-site="${ringed.at(-1)}"]`)
        await table.press(place)
        await expect(table.page.locator('[data-enlarged="space"]')).toBeVisible()
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'S61 S64 a replay plays with no mark in any of its frames',
    'log-turn',
    async (table) => {
        const { page } = table
        await table.press(page.getByRole('tab', { name: 'History' }))
        const list = await wholeLog(page)
        await expect(list).toBeVisible()
        const replay = (await moveIn(table)).locator('[data-history-replay]')
        await page.evaluate((marks) => {
            const frames: { replaying: boolean; marks: number }[] = []
            window.feudumMarkFrames = frames
            const watch = () => {
                if (window.feudumMarkFrames !== frames) {
                    return
                }
                frames.push({
                    replaying: window.feudumSession.isViewingHistory,
                    marks: document.querySelectorAll(marks).length
                })
                requestAnimationFrame(watch)
            }
            requestAnimationFrame(watch)
        }, Marks)
        await table.press(replay)
        await page.waitForFunction(() => window.feudumMarkFrames?.some((frame) => frame.replaying))
        await expect
            .poll(() => page.evaluate(() => window.feudumSession.isViewingHistory))
            .toBe(false)
        await table.settled()
        const frames = await page.evaluate(() => {
            const seen = window.feudumMarkFrames ?? []
            window.feudumMarkFrames = undefined
            return seen
        })
        const from = frames.findIndex(({ replaying }) => replaying)
        expect(frames.length - from).toBeGreaterThan(10)
        expect(frames.slice(from).filter(({ marks }) => marks > 0)).toEqual([])
    },
    ['desk', 'phone']
)

const places = ({ page }: ScenarioTable): Promise<(BoundingBox | null)[]> =>
    Promise.all(
        [
            '[data-board-surface]',
            '[data-board-view]',
            '[data-history-list]',
            '[data-bottom-hand]'
        ].map((part) => page.locator(part).first().boundingBox())
    )

const drawnIn = ({ page }: ScenarioTable) =>
    page.evaluate(() => {
        const { historyLog } = window.feudumSession
        return historyLog.entries
            .flatMap((entry) => {
                if (!('firstIndex' in entry)) {
                    return []
                }
                const parts = historyLog
                    .rowsOf(entry)
                    .lines.flatMap(({ actions }) =>
                        actions.flatMap(({ picture }) => picture?.rows.flat() ?? [])
                    )
                const spaces = parts.flatMap((part) =>
                    part.kind === 'space' ? [part.spaceId] : []
                )
                const moves = entry.actions.some(({ type }) => type === 'Move')
                return [
                    {
                        first: entry.firstIndex,
                        spaces: new Set(spaces).size,
                        moves,
                        replays: entry.replays
                    }
                ]
            })
            .toReversed()
    })

const endOf = async (press: Locator) => Number(await press.getAttribute('data-history-opens'))

async function moveIn(table: ScenarioTable): Promise<Locator> {
    const entry = (await drawnIn(table)).find(({ moves, replays }) => moves && replays)
    assertExists(entry, 'A turn has a Move')
    return table.page.locator(`[data-history-list] [data-first-index="${entry.first}"]`)
}

scenario(
    'S61 on a desk the pointer over an entry, or the keyboard on it, rings its places on the live table; it moves nothing and leaves nothing behind',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'History' }).click()
        const list = await wholeLog(page)
        await table.boardAtRest()
        const stood = await places(table)
        const rings = page.locator(`[data-board-surface] ${Mark}`)
        const entries = (await drawnIn(table)).slice(0, 10)
        expect(entries).toHaveLength(10)
        expect(entries.filter(({ spaces }) => spaces > 0).length).toBeGreaterThan(0)
        for (const { first, spaces } of entries) {
            const press = list.locator(`[data-first-index="${first}"] [data-history-opens]`)
            await press.scrollIntoViewIfNeeded()
            await press.hover()
            await expect(rings).toHaveCount(spaces)
            await expect(page.locator('[data-step-arrow], [data-step-gone]')).toHaveCount(0)
            expect(await places(table)).toEqual(stood)
            await page.mouse.move(5, 5)
            await expect(rings).toHaveCount(0)
        }
        expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)

        const newest = list.locator('[data-history-entry] [data-history-opens]').first()
        await newest.focus()
        for (const [at, { first, spaces }] of entries.entries()) {
            const press = list.locator(`[data-first-index="${first}"] [data-history-opens]`)
            for (let tab = 0; tab < 4; tab += 1) {
                if (await press.evaluate((button) => button.matches(':focus'))) break
                await page.keyboard.press('Tab')
            }
            await expect(press).toBeFocused()
            // The first came by the page and not by a key: whether it is ringed is the browser's
            // say.
            if (at > 0) {
                await expect(rings).toHaveCount(spaces)
            }
        }
        await page.getByRole('tab', { name: 'History' }).focus()
        await expect(rings).toHaveCount(0)
        expect(await places(table)).toEqual(stood)
    },
    Desks
)

scenario(
    'Contract, Where you are: the entry pointed at has the warm ground, and the gilt line only on the live table',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'History' }).click()
        const list = await wholeLog(page)
        const look = (press: Locator) =>
            press.evaluate((button) => {
                const { backgroundColor, boxShadow } = getComputedStyle(button)
                return { ground: backgroundColor, line: boxShadow }
            })
        const press = (await moveIn(table)).locator('[data-history-opens]')
        await page.mouse.move(5, 5)
        const bare = await look(press)
        expect(bare.line).toBe('none')
        await press.hover()
        const live = await look(press)
        expect(live.ground).not.toBe(bare.ground)
        expect(live.line).not.toBe('none')

        await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
        await table.settled()
        const here = list.locator('[data-history-here]')
        await page.mouse.move(5, 5)
        expect(await look(here)).toEqual(live)
        await here.hover()
        expect(await look(here)).toEqual(live)
        const other = list.locator('.body:not([data-history-here])').first()
        await other.hover()
        expect(await look(other)).toEqual({ ground: live.ground, line: 'none' })
        expect(await look(here)).toEqual(live)
    },
    Desks
)

scenario(
    'S61 the focused entry a step back takes out of the list is let go of: back on the live table it has no ring',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'History' }).click()
        const list = await wholeLog(page)
        const rings = page.locator(`[data-board-surface] ${Mark}`)
        const entry = (await drawnIn(table)).find(({ spaces }) => spaces > 0)
        assertExists(entry, 'An entry names a place')
        const press = list.locator(`[data-first-index="${entry.first}"] [data-history-opens]`)
        await press.hover()
        await expect(rings).toHaveCount(entry.spaces)
        await goTo(table, entry.first - 1)
        await table.settled()
        await expect(press).toHaveCount(0)
        // The mouse is off the list, but the entry it was on is not told so.
        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await page.mouse.move(5, 5)
        await table.settled()
        await expect(press).toHaveCount(1)
        await expect(rings).toHaveCount(0)
    },
    Desks
)

scenario(
    'S61 pointing marks nothing while a card is picked; a step back gives the board to its own marks, with the pointer still on the list',
    'log-turn',
    async (table) => {
        const { page } = table
        await page.getByRole('tab', { name: 'History' }).click()
        const list = await wholeLog(page)
        await expect(list).toBeVisible()
        const press = (await moveIn(table)).locator('[data-history-opens]')
        const rings = page.locator(`[data-board-surface] ${Mark}`)
        await press.hover()
        await expect(rings).not.toHaveCount(0)

        const kind = await page.locator('[data-hand-card]').first().getAttribute('data-hand-card')
        await table.pickHand(kind ?? '')
        await table.settled()
        await press.hover()
        await expect(page.locator(Marks)).toHaveCount(0)
        await page.mouse.move(5, 5)
        await page.keyboard.press('Escape')
        await press.hover()
        await goTo(table, await endOf(press))
        await table.settled()
        await expect(rings).not.toHaveCount(0)
        const own = await page.evaluate(() => window.feudumSession.stepPicture?.spaces.length)
        await expect(rings).toHaveCount(own ?? -1)
        await stepBack(page).click()
        await table.settled()
        expect(await rings.count()).toBe(
            await page.evaluate(() => window.feudumSession.stepPicture?.spaces.length ?? 0)
        )
    },
    Desks
)

scenario(
    'S61 a finger on an entry points at nothing on the table: a step shown has its own marks, and the live table none',
    'log-turn',
    async (table) => {
        const { page } = table
        await table.press(page.getByRole('tab', { name: 'History' }))
        await expect(await wholeLog(page)).toBeVisible()
        const press = (await moveIn(table)).locator('[data-history-opens]')
        await press.tap()
        await expect(page.locator('[data-moment]')).toBeVisible()
        await expect(page.locator(`[data-board-surface] :is(${Marks})`)).toHaveCount(0)
        await page.locator('[data-moment-close]').tap()
        await expect(page.locator(Marks)).toHaveCount(0)
        await goTo(table, await endOf(press))
        const { ringed, said } = await marksAt(table)
        expect(ringed.toSorted()).toEqual(said.toSorted())
        await page.evaluate(() => window.feudumSession.history.goToEnd())
        await table.settled()
        await expect(page.locator(Marks)).toHaveCount(0)
    },
    Phones
)

scenario(
    'Contract, Animation plan: the marks fade in, and stand at once with reduced motion',
    'log-whole-game',
    async (table) => {
        const { page } = table
        const [at] = await lastOf(table, ActionType.Move)
        const names = () =>
            page
                .locator('[data-mark-line]')
                .first()
                .evaluate((line) => getComputedStyle(line).animationName)
        await goTo(table, at)
        await table.settled()
        expect(await names()).not.toBe('none')
        await page.emulateMedia({ reducedMotion: 'reduce' })
        expect(await names()).toBe('none')
    },
    Desks
)
