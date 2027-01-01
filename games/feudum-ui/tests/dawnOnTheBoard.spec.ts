import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { boxOf } from './helpers.js'
import { expect, test } from './errorWatch.js'
import { ZoomRow } from './locators.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface Drawn {
    readonly name: string
    readonly id?: string
    readonly box: BoundingBox
}

interface DawnFrame {
    readonly at: number
    readonly map: BoundingBox
    readonly view: BoundingBox
    readonly tokens: readonly Drawn[]
    readonly rings: readonly Drawn[]
    readonly stacks: readonly Drawn[]
    readonly updating: boolean
}

declare global {
    interface Window {
        feudumDawnFrames?: DawnFrame[]
        feudumPressedAt?: number
    }
}

async function watchTheDawn(page: Page): Promise<void> {
    await page.evaluate(() => {
        const frames: DawnFrame[] = []
        window.feudumDawnFrames = frames
        const boxIn = (element: Element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            return { x, y, width, height }
        }
        const drawn = (selector: string, name: string) =>
            [...document.querySelectorAll(selector)].flatMap((element) =>
                Number(element.getAttribute('opacity') ?? 1) > 0.99
                    ? [
                          {
                              name: element.getAttribute(name) ?? '',
                              id: element.getAttribute('data-transient') ?? undefined,
                              box: boxIn(element)
                          }
                      ]
                    : []
            )
        const read = () => {
            const map = document.querySelector('[data-board-surface]')
            const view = document.querySelector('[data-board-view]')
            if (map && view) {
                frames.push({
                    at: performance.now(),
                    map: boxIn(map),
                    view: boxIn(view),
                    tokens: drawn('[data-transient]', 'data-token'),
                    rings: drawn('[data-step-ring]', 'data-step-ring'),
                    stacks: drawn('[data-stack]', 'data-stack'),
                    updating: Reflect.get(window, 'feudumSession')?.updatingVisibleState === true
                })
            }
            if (window.feudumDawnFrames === frames) {
                requestAnimationFrame(read)
            }
        }
        requestAnimationFrame(read)
    })
}

async function framesSeen(page: Page): Promise<readonly DawnFrame[]> {
    return page.evaluate(() => {
        const frames = window.feudumDawnFrames ?? []
        window.feudumDawnFrames = undefined
        return frames
    })
}

/** R-3.2 */
function lastForfeit(page: Page): Promise<void> {
    return page.evaluate(() => window.feudumFixture.forfeitRound())
}

const ringCount = (page: Page) => page.locator('[data-step-ring]').count()

async function dawnOver(table: ScenarioTable): Promise<void> {
    await table.settled()
    await expect(table.page.locator('[data-dawn-table]')).toHaveCount(0)
    await expect.poll(() => ringCount(table.page), { timeout: 5000 }).toBe(0)
    await table.boardAtRest()
}

const within = (box: BoundingBox, view: BoundingBox, slack = 1) =>
    box.x >= view.x - slack &&
    box.y >= view.y - slack &&
    box.x + box.width <= view.x + view.width + slack &&
    box.y + box.height <= view.y + view.height + slack

const slid = (a: BoundingBox, b: BoundingBox) => Math.hypot(a.x - b.x, a.y - b.y)

const onMap = (box: BoundingBox, map: BoundingBox, width = map.width): BoundingBox => ({
    x: ((box.x - map.x) * width) / map.width,
    y: ((box.y - map.y) * width) / map.width,
    width: (box.width * width) / map.width,
    height: (box.height * width) / map.width
})

/** In ms: a step's slide starts slowly. */
const SlideShows = 60

/** A piece may set off with the slide, and is looked at once that stops. */
function playing(frames: readonly DawnFrame[]): readonly (Drawn & { view: BoundingBox })[] {
    const seen: (Drawn & { view: BoundingBox })[] = []
    let stood = frames.at(0)
    for (const [index, frame] of frames.entries()) {
        const { at, map, view, tokens, rings } = frame
        if (index === 0 || !stood || slid(map, frames[index - 1].map) >= 0.05) {
            continue
        }
        seen.push(...rings.map((ring) => ({ ...ring, view })))
        const slides = frames
            .slice(index + 1)
            .filter(({ at: later }) => later - at <= SlideShows)
            .some((next) => slid(map, next.map) >= 0.05)
        if (slides) {
            continue
        }
        const { map: stoodAt, tokens: stoodThen } = stood
        const resized = Math.abs(stoodAt.width - map.width) >= 0.1
        const moves = tokens.filter((token) => {
            const was = stoodThen.find(({ id }) => id === token.id)
            const moved = was && slid(onMap(was.box, stoodAt, map.width), onMap(token.box, map))
            return moved === undefined || moved > (resized ? 0.5 : 0.05)
        })
        seen.push(...moves.map((token) => ({ ...token, view })))
        stood = frame
    }
    return seen
}

/** A rotated shape's own box is measured too wide. */
function drawnBox({ name, box }: Drawn, phone: boolean): BoundingBox {
    if (name !== 'die') {
        return box
    }
    const size = (phone ? 58 : 74) * (44 / 60) * 1.27
    return {
        x: box.x + (box.width - size) / 2,
        y: box.y + (box.height - size) / 2,
        width: size,
        height: size
    }
}

function cutIn(frames: readonly DawnFrame[], phone: boolean): readonly string[] {
    const cut = playing(frames).filter((drawn) => !within(drawnBox(drawn, phone), drawn.view))
    return [...new Set(cut.map(({ name }) => name))]
}

function landedOver(frames: readonly DawnFrame[]): readonly string[] {
    const seen = frames.flatMap(({ map, rings }) =>
        rings
            .filter(({ name }) => name === 'landed')
            .map(({ box }) => {
                const across = (box.x + box.width / 2 - map.x) / map.width
                return across < 0.2 ? 'left boards' : across > 0.8 ? 'right boards' : 'spaces'
            })
    )
    return [...new Set(seen)].sort()
}

async function standsAt(page: Page) {
    const map = await boxOf(page.locator('[data-board-surface]'))
    const view = await boxOf(page.locator('[data-board-view]'))
    return {
        left: (view.x + view.width / 2 - map.x) / map.width,
        head: map.y - view.y
    }
}

/** The hand has come back too and may have taken some of its height. */
async function expectBack(page: Page, before: Awaited<ReturnType<typeof standsAt>>) {
    await expect(async () => {
        const after = await standsAt(page)
        expect(Math.abs(after.left - before.left)).toBeLessThan(0.002)
        expect(Math.abs(after.head - before.head)).toBeLessThanOrEqual(1)
    }).toPass({ timeout: 3000 })
}

const Sizes = [
    { width: 1440, height: 900 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

function sizesHeld(frames: readonly { readonly map: BoundingBox }[]): readonly number[] {
    const held: number[] = []
    for (const [index, { map }] of frames.entries()) {
        const still = index > 0 && Math.abs(frames[index - 1].map.width - map.width) < 0.1
        if (still && Math.abs((held.at(-1) ?? 0) - map.width) >= 0.1) {
            held.push(map.width)
        }
    }
    return held
}

for (const viewport of Sizes) {
    const phone = Math.min(viewport.width, viewport.height) < 500
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        // R-4.12.3 In `dawn-roll` a serf is asked before the goods come.
        for (const [fixture, shows] of [
            ['dawn-roll', []],
            ['dawn-refused', ['good']],
            ['dawn-refill', ['good']]
        ] as const) {
            test(`R-4.11, R-4.12 ${fixture}: each step whole in the view, its size changed once at most, and the view back where it was`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, phone)
                await table.boardAtRest()
                const before = await standsAt(page)
                await watchTheDawn(page)
                await lastForfeit(page)
                await dawnOver(table)
                const frames = await framesSeen(page)
                const kinds = new Set(
                    frames.flatMap(({ tokens }) => tokens.map(({ name }) => name))
                )
                expect([...kinds]).toEqual(
                    expect.arrayContaining(['die', 'tile', 'glow', ...shows])
                )
                const looks = new Set(frames.flatMap(({ rings }) => rings.map(({ name }) => name)))
                expect([...looks]).toEqual(
                    expect.arrayContaining(['named', ...shows.map(() => 'landed')])
                )
                const steps = frames.filter(({ updating }) => updating)
                // R-4.12.1
                expect(sizesHeld(steps).length).toBeLessThanOrEqual(2)
                expect(cutIn(steps, phone)).toEqual([])
                if (fixture === 'dawn-roll') {
                    // R-4.12.3
                    return
                }
                await expectBack(page, before)
                if (viewport.height > 500) {
                    const ringed = frames.findLast(({ rings }) => rings.length > 0)
                    assertExists(ringed, 'The last step rings what it brought')
                    expect(ringed.updating).toBe(false)
                    expect(ringed.rings.filter(({ box }) => !within(box, ringed.view))).toEqual([])
                }
            })
        }

        test('R-4.11.1 a refused face: its stack is ringed red with a cross, then Desert’s in gold', async ({
            page
        }) => {
            await openFixture(page, 'dawn-refused')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            await watchTheDawn(page)
            await lastForfeit(page)
            await dawnOver(table)
            const frames = await framesSeen(page)
            const ringed = (look: string) =>
                new Set(
                    frames.flatMap(({ rings, stacks }) =>
                        rings
                            .filter(({ name }) => name === look)
                            .map(({ box }) => {
                                const middle = box.x + box.width / 2
                                return stacks.find(
                                    (stack) =>
                                        middle > stack.box.x &&
                                        middle < stack.box.x + stack.box.width
                                )?.name
                            })
                    )
                )
            const refused = [...ringed('refused')]
            expect(refused).toHaveLength(1)
            expect(refused[0]).not.toBe('desert')
            expect([...ringed('named')]).toEqual(['desert'])
            const at = (look: string) =>
                frames.findIndex(({ rings }) => rings.some(({ name }) => name === look))
            expect(at('refused')).toBeGreaterThan(-1)
            expect(at('refused')).toBeLessThan(at('named'))
        })
    })
}

/** As on a slow phone or in a throttled tab. */
function lateTimers(page: Page, by: number): Promise<void> {
    return page.evaluate((late) => {
        const { setTimeout } = window
        const later = (run: () => void, after = 0) =>
            setTimeout.call(window, run, after >= 300 ? after + late : after)
        Reflect.set(window, 'setTimeout', later)
    }, by)
}

for (const viewport of [Sizes[0], Sizes[1], Sizes[3]]) {
    const phone = viewport.width < 1000
    test.describe(`the third dawn's refill: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        for (const how of ['reduced motion', 'late timers'] as const) {
            test(`R-4.12.5 with ${how}, the view stays with every stop while it is ringed`, async ({
                page
            }) => {
                if (how === 'reduced motion') {
                    await page.emulateMedia({ reducedMotion: 'reduce' })
                }
                await openFixture(page, 'dawn-refill')
                const table = new ScenarioTable(page, phone)
                await table.boardAtRest()
                const before = await standsAt(page)
                if (how === 'late timers') {
                    await lateTimers(page, 400)
                }
                await watchTheDawn(page)
                await lastForfeit(page)
                await dawnOver(table)
                const frames = await framesSeen(page)
                expect(landedOver(frames)).toEqual(['left boards', 'right boards', 'spaces'])
                const steps = frames.filter(({ updating }) => updating)
                const kinds = new Set(playing(steps).map(({ name }) => name))
                expect([...kinds]).toEqual(
                    expect.arrayContaining(['die', 'tile', 'glow', 'good', 'named', 'landed'])
                )
                expect(cutIn(steps, phone)).toEqual([])
                await expectBack(page, before)
            })
        }
    })
}

const ringed = (page: Page) =>
    page.waitForFunction(() => document.querySelector('[data-step-ring="named"]'))

async function middleOfTheView(page: Page) {
    const view = await boxOf(page.locator('[data-board-view]'))
    return { x: view.x + view.width / 2, y: view.y + view.height / 2 }
}

async function middleInView(page: Page, target: Locator) {
    const view = await boxOf(page.locator('[data-board-view]'))
    const box = await boxOf(target)
    const row = await boxOf(page.locator(ZoomRow))
    const seen = {
        left: Math.max(box.x, view.x),
        right: Math.min(box.x + box.width, view.x + view.width),
        top: Math.max(box.y, view.y),
        foot: Math.min(box.y + box.height, view.y + view.height)
    }
    const clear = [
        { ...seen, left: Math.max(seen.left, row.x + row.width) },
        { ...seen, foot: Math.min(seen.foot, row.y) }
    ]
    const room = ({ left, right, top, foot }: typeof seen) =>
        Math.max(0, right - left) * Math.max(0, foot - top)
    const [most] = clear.toSorted((a, b) => room(b) - room(a))
    expect(room(most), 'some of it is in view and clear of the zoom row').toBeGreaterThan(0)
    const middle = { x: (most.left + most.right) / 2, y: (most.top + most.foot) / 2 }
    const onTheMap = await page.evaluate(
        ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[data-board-surface]')),
        middle
    )
    expect(onTheMap, 'the press meets the map').toBe(true)
    return middle
}

async function acrossTo(page: Page, target: Locator): Promise<number> {
    const view = await boxOf(page.locator('[data-board-view]'))
    const box = await boxOf(target)
    const gap = view.x + view.width / 2 - (box.x + box.width / 2)
    // In a low view a longer pan would set off from the zoom row.
    const most = Math.min(220, view.width - 60)
    return Math.abs(gap) < view.width / 2 - 10 ? 0 : Math.max(-most, Math.min(most, gap))
}

async function boardMostInView(page: Page): Promise<Locator> {
    const view = await boxOf(page.locator('[data-board-view]'))
    const boards = await page.locator('[data-board-surface] [data-guild-board]').all()
    const shows = await Promise.all(
        boards.map(async (board) => {
            const box = await boxOf(board)
            const across =
                Math.min(box.x + box.width, view.x + view.width) - Math.max(box.x, view.x)
            const down =
                Math.min(box.y + box.height, view.y + view.height) - Math.max(box.y, view.y)
            return { board, room: Math.max(0, across) * Math.max(0, down) }
        })
    )
    const [most] = shows.toSorted((a, b) => b.room - a.room)
    expect(most.room).toBeGreaterThan(0)
    return most.board
}

const actionsSent = (page: Page) => page.evaluate(() => window.feudumFixture.host.actions.length)

for (const viewport of [Sizes[0], Sizes[1], Sizes[3]]) {
    const phone = viewport.width < 1000
    test.describe(`a press, a drag: ${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        test('R-1.2 a press ends every step at once, and does nothing else; the board then takes presses', async ({
            page
        }) => {
            await openFixture(page, 'dawn-refill')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const before = await standsAt(page)
            const sent = lastForfeit(page)
            await ringed(page)
            await watchTheDawn(page)
            await page.evaluate(() => {
                const pressed = () => {
                    window.feudumPressedAt = performance.now()
                }
                window.addEventListener('click', pressed, { capture: true, once: true })
            })
            const { x, y } = await middleOfTheView(page)
            await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
            await sent
            await table.settled()
            const frames = await framesSeen(page)
            const pressedAt = await page.evaluate(() => window.feudumPressedAt)
            assertExists(pressedAt, 'The press was watched')
            const after = frames.filter(({ at }) => at > pressedAt)
            expect(after.length).toBeGreaterThan(1)
            expect(playing(after).map(({ name }) => name)).toEqual([])
            await expect(page.locator('[data-transient]')).toHaveCount(0)
            await expect(page.locator('[data-step-ring]')).toHaveCount(0)
            await expect(page.locator('[data-guild-read]')).toHaveCount(0)
            await expect(page.getByRole('dialog')).toHaveCount(0)
            await table.boardAtRest()
            await expectBack(page, before)
            const updating = await page.evaluate(
                () => Reflect.get(window, 'feudumSession')?.updatingVisibleState
            )
            expect(updating).toBe(false)
            // R-3.2
            await expect(table.hand()).toBeVisible()
        })

        test('R-1.2 a press on a guild board while it fills ends the dawn alone; the next reads the board', async ({
            page
        }) => {
            await openFixture(page, 'dawn-refill')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const sent = lastForfeit(page)
            const board = page.locator('[data-board-surface] [data-guild-board="farmer"]')
            await page.waitForFunction(() => {
                const boxIn = (selector: string) =>
                    document.querySelector(selector)?.getBoundingClientRect()
                const filled = boxIn('[data-board-surface] [data-guild-board="farmer"]')
                const view = boxIn('[data-board-view]')
                return [...document.querySelectorAll('[data-step-ring="landed"]')].some((ring) => {
                    const { x, y, width, height } = ring.getBoundingClientRect()
                    const middle = { x: x + width / 2, y: y + height / 2 }
                    return [filled, view].every(
                        (box) =>
                            box &&
                            middle.x > box.left &&
                            middle.x < box.right &&
                            middle.y > box.top &&
                            middle.y < box.bottom
                    )
                })
            })
            const known = await actionsSent(page)
            const { x, y } = await middleInView(page, board)
            await (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
            await sent
            await table.settled()
            await expect(page.locator('[data-step-ring]')).toHaveCount(0)
            await expect(page.locator('[data-guild-read]')).toHaveCount(0)
            await expect(table.playedSlot()).toHaveCount(0)
            await expect(table.lit()).toHaveCount(0)
            expect(await actionsSent(page)).toBe(known)
            await table.boardAtRest()
            // The hand's place leaves a phone held sideways a low view, so the board is brought
            // across only.
            for (let pan = 0; pan < 5 && (await acrossTo(page, board)) !== 0; pan += 1) {
                const by = await acrossTo(page, board)
                await (phone ? table.touchPan(by, 0) : table.dragView(by, 0))
                await table.boardAtRest()
            }
            const shown = await boardMostInView(page)
            const again = await middleInView(page, shown)
            await (phone
                ? page.touchscreen.tap(again.x, again.y)
                : page.mouse.click(again.x, again.y))
            await expect(page.locator('[data-guild-read]')).toBeVisible()
        })

        test('R-1.2 a player who drags the map keeps it: it slides no more', async ({ page }) => {
            await openFixture(page, 'dawn-refill')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const sent = lastForfeit(page)
            await ringed(page)
            const { x, y } = await middleOfTheView(page)
            await dragBy(page, phone, { x, y }, 90)
            await watchTheDawn(page)
            await sent
            await dawnOver(table)
            const frames = await framesSeen(page)
            const kinds = new Set(frames.flatMap(({ tokens }) => tokens.map(({ name }) => name)))
            expect([...kinds]).toContain('good')
            const steps = frames.filter(({ updating }) => updating)
            const [first] = steps
            const across = ({ map, view }: DawnFrame) =>
                ((view.x + view.width / 2 - map.x) * first.map.width) / map.width
            for (const [index, frame] of steps.entries()) {
                expect(Math.abs(across(frame) - across(first))).toBeLessThanOrEqual(1)
                // The map is refitted by the frame after its view takes the height.
                const [earlier, before] = steps.slice(Math.max(0, index - 2), index)
                if (before && Math.abs(earlier.view.height - frame.view.height) < 0.5) {
                    expect(slid(frame.map, before.map)).toBeLessThanOrEqual(1)
                }
            }
            const heights = steps.map(({ view }) => Math.round(view.height))
            expect(new Set(heights).size).toBeLessThanOrEqual(2)
        })
    })
}

async function dragBy(
    page: Page,
    phone: boolean,
    { x, y }: { x: number; y: number },
    by: number
): Promise<void> {
    if (!phone) {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + by / 2, y, { steps: 4 })
        await page.mouse.move(x + by, y, { steps: 4 })
        await page.mouse.up()
        return
    }
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
        client.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: at === undefined ? [] : [{ x: at, y }]
        })
    await touch('touchStart', x)
    for (let step = 1; step <= 6; step += 1) {
        await touch('touchMove', x + (by * step) / 6)
        await page.waitForTimeout(16)
    }
    // Held a moment, so the map stops with the finger.
    await page.waitForTimeout(120)
    await touch('touchMove', x + by)
    await touch('touchEnd')
}

test.describe('with reduced motion', () => {
    test.use({ viewport: Sizes[1], hasTouch: true, isMobile: true })

    test('S65 R-4.11, R-4.12 nothing moves: the stack’s ring, the tile, the marker and the goods show in turn', async ({
        page
    }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await openFixture(page, 'dawn-refused')
        const table = new ScenarioTable(page, true)
        await table.boardAtRest()
        await watchTheDawn(page)
        await lastForfeit(page)
        await dawnOver(table)
        const frames = await framesSeen(page)
        const places = new Map<string, readonly BoundingBox[]>()
        for (const { tokens, map } of frames) {
            // A tile on its edge, half turned, draws nothing.
            for (const { name, id, box } of tokens.filter(({ box }) => box.width > 0.5)) {
                const at = onMap(box, map, frames[0].map.width)
                const piece = `${name} ${id}`
                const seen = places.get(piece) ?? []
                const known = seen.some(
                    (was) => slid(was, at) < 1 && Math.abs(was.width - at.width) < 1
                )
                places.set(piece, known ? seen : [...seen, at])
            }
        }
        const kinds = new Set([...places.keys()].map((piece) => piece.split(' ')[0]))
        expect([...kinds]).toEqual(expect.arrayContaining(['die', 'tile', 'glow', 'good']))
        for (const [name, seen] of places) {
            expect([name, seen.length]).toEqual([name, 1])
        }
        const shownFor = (look: string) => {
            const shown = frames.filter(({ rings }) => rings.some(({ name }) => name === look))
            return (shown.at(-1)?.at ?? 0) - (shown.at(0)?.at ?? 0)
        }
        expect(shownFor('named')).toBeGreaterThan(400)
        expect(shownFor('landed')).toBeGreaterThan(800)
    })
})
