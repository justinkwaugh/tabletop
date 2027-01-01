import { assertExists, type Point } from '@tabletop/common'
import { ActionType, type SpaceId } from '@tabletop/feudum'
import type { FixturePage } from '../src/lib/testing/fixtureTablePage.js'
import { expect } from './errorWatch.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

type Steps = Parameters<FixturePage['roads']>[0]

/** In the board's own units. */
interface WalkFrame {
    readonly at: number
    readonly pieces: Readonly<Record<string, Point>>
    readonly trail: number
    readonly ghosts: number
    readonly lit: number
    readonly sent: boolean
    readonly coins: readonly Point[]
    readonly shillings: number
    readonly tag: string
}

declare global {
    interface Window {
        feudumWalk?: WalkFrame[]
        /** In the frame that shows a piece on its way. */
        feudumMidWalk?: () => void
        feudumLive?: number
    }
}

const One = 'pawn:p1:1'
const Two = 'pawn:p1:2'
const Desert1 = 'space:space.desert.1'
const Desert3 = 'space:space.desert.3'
const Forest2 = 'space:space.forest.2'
const Forest3 = 'space:space.forest.3'

/** In board units, a slot's own rounding with it. */
const OffRoad = 2
const Still = 1

const road = (from: SpaceId, to: SpaceId): Steps[number] => ({ from, to, medium: 'road' })

async function framesOf(
    table: ScenarioTable,
    act: () => Promise<void>
): Promise<readonly WalkFrame[]> {
    await table.page.evaluate(() => {
        const frames: WalkFrame[] = []
        window.feudumWalk = frames
        const { host, seat } = window.feudumFixture
        const sentBefore = host.sent.get(seat)?.length ?? 0
        const look = () => {
            if (window.feudumWalk !== frames) {
                return
            }
            const surface = document.querySelector('[data-board-surface]')
            const board = surface instanceof SVGSVGElement ? surface.getScreenCTM() : null
            if (!surface || !board) {
                throw new Error('The table draws its board')
            }
            const toBoard = board.inverse()
            const pieces = [...surface.querySelectorAll<SVGGElement>('[data-motion]')].flatMap(
                (piece) => {
                    const drawn = piece.getScreenCTM()
                    const { x, y } = new DOMPoint(drawn?.e, drawn?.f).matrixTransform(toBoard)
                    return [[piece.getAttribute('data-motion') ?? '', { x, y }] as const]
                }
            )
            const cell = document.querySelector('[data-own-plate] [data-plate-cell="shillings"]')
            frames.push({
                at: performance.now(),
                pieces: Object.fromEntries(pieces),
                trail: surface.querySelectorAll('[data-trail]').length,
                ghosts: surface.querySelectorAll('[data-staged-ghost]').length,
                lit: surface.querySelectorAll('[data-pick-role="lit"]').length,
                sent: (host.sent.get(seat)?.length ?? 0) > sentBefore,
                coins: [...document.querySelectorAll<HTMLElement>('[data-flight-row="shillings"]')]
                    .filter(({ style }) => style.visibility === 'visible')
                    .map((coin) => {
                        const { x, y, width, height } = coin.getBoundingClientRect()
                        const middle = new DOMPoint(x + width / 2, y + height / 2)
                        const at = middle.matrixTransform(toBoard)
                        return { x: at.x, y: at.y }
                    }),
                shillings: Number(cell?.getAttribute('data-plate-count') ?? -1),
                tag: cell?.querySelector('[data-plate-tag]')?.textContent?.trim() ?? ''
            })
            const [{ pieces: began }] = frames
            const walks = pieces.some(([key, { x, y }]) => {
                const from = began[key]
                return from !== undefined && Math.hypot(x - from.x, y - from.y) > 20
            })
            if (walks && window.feudumMidWalk) {
                const then = window.feudumMidWalk
                window.feudumMidWalk = undefined
                then()
            }
            requestAnimationFrame(look)
        }
        look()
    })
    await act()
    await table.settled()
    return table.page.evaluate(async () => {
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
        const frames = window.feudumWalk ?? []
        window.feudumWalk = undefined
        return frames
    })
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function along(
    line: readonly Point[],
    point: Point
): { readonly gone: number; readonly off: number } {
    let before = 0
    let best = { gone: 0, off: Infinity }
    line.slice(1).forEach((to, index) => {
        const from = line[index]
        const length = apart(from, to)
        const dot = (point.x - from.x) * (to.x - from.x) + (point.y - from.y) * (to.y - from.y)
        const t = length === 0 ? 0 : Math.min(1, Math.max(0, dot / length ** 2))
        const off = apart(point, {
            x: from.x + (to.x - from.x) * t,
            y: from.y + (to.y - from.y) * t
        })
        if (off < best.off) {
            best = { gone: before + length * t, off }
        }
        before += length
    })
    return best
}

const placesOf = (frames: readonly WalkFrame[], piece: string): readonly Point[] =>
    frames.map((frame) => {
        const at = frame.pieces[piece]
        assertExists(at, `${piece} is drawn in every frame`)
        return at
    })

async function expectWalked(
    table: ScenarioTable,
    frames: readonly WalkFrame[],
    piece: string,
    steps: Steps
): Promise<void> {
    const places = placesOf(frames, piece)
    const walked = await table.page.evaluate((all) => window.feudumFixture.roads(all), steps)
    const line = [places[0], ...walked, places[places.length - 1]]
    const way = places.map((at) => along(line, at))
    expect(Math.max(...way.map(({ off }) => off))).toBeLessThan(OffRoad)
    const back = way.slice(1).map(({ gone }, index) => way[index].gone - gone)
    expect(Math.max(...back), `${piece} never goes back`).toBeLessThan(Still)
    const between = way.filter(
        ({ gone }) => gone > Still * 5 && gone < way[way.length - 1].gone - Still * 5
    )
    expect(between.length, `${piece} is seen on its way`).toBeGreaterThan(5)
}

function expectStill(frames: readonly WalkFrame[], piece: string): void {
    const places = placesOf(frames, piece)
    expect(Math.max(...places.map((at) => apart(at, places[0])))).toBeLessThan(Still)
}

const movesSent = ({ page }: ScenarioTable) =>
    page.evaluate(
        (type) =>
            (window.feudumFixture.host.sent.get('p1') ?? []).filter((one) => one.type === type)
                .length,
        ActionType.Move
    )

/** R-3.7.4 */
async function turnPilfersDown(table: ScenarioTable): Promise<void> {
    const crosses = table.page.locator(
        '[data-board-surface] :is([data-pick^="pilfer:"], [data-chip-of^="pilfer:"]) [data-decline] [role="button"]'
    )
    while ((await movesSent(table)) === 0) {
        await table.press(crosses.first())
    }
}

const done = ({ page }: ScenarioTable) => page.locator('[data-played-done]')

const Widths = ['desk', 'phone'] as const

scenario(
    'R-3.7.1 A pressed step walks its road, then the next reach lights; the send walks only the last',
    'move-reach-three',
    async (table) => {
        await table.playCard('Move')
        const far = await framesOf(table, () => table.pressPick(Forest3))
        const roads = await table.page.evaluate(() => window.feudumSession.move.pick?.trail ?? [])
        expect(roads.length).toBeGreaterThan(0)
        await expectWalked(table, far, One, roads)
        // The ghost comes from the press, the others as it lands.
        const landing = far.findIndex(({ trail }) => trail > 0)
        const end = placesOf(far, One).at(-1)
        assertExists(end, 'It ends somewhere')
        expect(apart(far[landing].pieces[One], end)).toBeLessThan(Still)
        const walking = far.filter(({ ghosts, trail }) => ghosts > 0 && trail === 0)
        expect(walking.length).toBeGreaterThan(5)
        expect(Math.max(...walking.map(({ lit }) => lit))).toBe(0)
        expect(far[far.length - 1].lit).toBeGreaterThan(0)
        expect(await movesSent(table)).toBe(0)

        const next = await table.page.evaluate(
            () =>
                document
                    .querySelector('[data-board-surface] [data-pick-role="lit"][data-reach="1"]')
                    ?.getAttribute('data-pick') ?? ''
        )
        const last = await framesOf(table, () => table.pressPick(next))
        expect(await movesSent(table)).toBe(1)
        const sent = await table.page.evaluate(
            () => window.feudumFixture.host.sent.get('p1')?.at(-1) ?? undefined
        )
        const step = Reflect.get(sent ?? {}, 'steps').at(-1)
        await expectWalked(table, last, One, [
            { from: roads[roads.length - 1].to, to: step.to, medium: step.medium }
        ])
        const after = last.filter(({ sent: gone }) => gone)
        expect(after.length).toBeGreaterThan(5)
        expect(after.filter(({ ghosts, trail }) => ghosts + trail > 0)).toEqual([])
    },
    [...Widths]
)

scenario(
    'R-3.7.1 Two pieces each walk at their press; Done sends and neither walks again',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(One)
        const first = await framesOf(table, () => table.pressPick(Desert1))
        await expectWalked(table, first, One, [road('space.desert.3', 'space.desert.1')])
        expectStill(first, Two)
        await table.pressPick(Two)
        const second = await framesOf(table, () => table.pressPick(Forest2))
        await expectWalked(table, second, Two, [road('space.forest.1', 'space.forest.2')])
        expectStill(second, One)
        const send = await framesOf(table, async () => {
            await table.press(done(table))
            await turnPilfersDown(table)
        })
        expect(await movesSent(table)).toBe(1)
        expectStill(send, One)
        expectStill(send, Two)
    },
    [...Widths]
)

scenario(
    'R-3.7.3 Godspeed’s monk walks once, at its press, and the pilfer after it moves no piece',
    'move-two-monks',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(One)
        await expectWalked(table, await framesOf(table, () => table.pressPick(Desert1)), One, [
            road('space.desert.3', 'space.desert.1')
        ])
        await table.press(done(table))
        await table.press(table.chip(Two).locator('[role="button"], [data-chip-press]').first())
        const speed = await framesOf(table, () => table.pressPick(Desert3))
        await expectWalked(table, speed, Two, [road('space.desert.4', 'space.desert.3')])
        expect(speed[speed.length - 1].ghosts).toBe(0)
        const last = await framesOf(table, () => turnPilfersDown(table))
        expectStill(last, One)
        expectStill(last, Two)
        expect(await movesSent(table)).toBe(1)
    },
    [...Widths]
)

scenario(
    'R-X.1, R-2.2 Another seat sees nothing of the draft, then the whole Move once; so does a replay',
    'move-trail',
    async (table) => {
        const { page } = table
        const mover = await page.evaluateHandle(() => window.feudumSession)
        await table.showSeat('p3')
        await table.boardAtRest()
        const quiet = await framesOf(table, () =>
            mover.evaluate(
                async (session, targets) => {
                    await session.playFromHand('move')
                    for (const target of targets) {
                        await session.pressBoardTarget(target)
                    }
                },
                [One, Desert1, Two, Forest2] as const
            )
        )
        const told = quiet.map(({ pieces, ghosts, trail, lit }) =>
            JSON.stringify({ pieces, ghosts, trail, lit })
        )
        expect(new Set(told).size).toBe(1)
        const roads: Steps = [road('space.desert.3', 'space.desert.1')]
        const count = await page.evaluate(() => window.feudumSession.gameState.actionCount)
        const seen = await framesOf(table, async () => {
            await mover.evaluate(async (session) => {
                await session.pressPlayedDone()
                const cross = () =>
                    [...session.boardOffer.targets].find(
                        ([target, { role, declines }]) =>
                            target.startsWith('pilfer:') && role === 'lit' && declines
                    )?.[0]
                for (let target = cross(); target; target = cross()) {
                    await session.declineBoardTarget(target)
                }
            })
            await expect
                .poll(() => page.evaluate(() => window.feudumSession.gameState.actionCount))
                .toBeGreaterThan(count)
        })
        expect(await movesSent(table)).toBe(1)
        await expectWalked(table, seen, One, roads)
        await expectWalked(table, seen, Two, [road('space.forest.1', 'space.forest.2')])
        const ends = (piece: string) => {
            const places = placesOf(seen, piece)
            const end = places[places.length - 1]
            return places.findIndex((at) => apart(at, end) < Still)
        }
        const starts = (piece: string) =>
            placesOf(seen, piece).findIndex((at, _, all) => apart(at, all[0]) > Still)
        expect(starts(Two)).toBeGreaterThanOrEqual(ends(One))

        await table.showSeat('p1')
        await table.press(page.getByRole('tab', { name: 'History' }))
        const replay = page.locator('[data-history-list] [data-history-replay]').first()
        const again = await framesOf(table, async () => {
            await table.press(replay)
            // Upright the list slides off the table first.
            await page.waitForFunction(() => window.feudumSession.historyLog.replaying)
            await expect
                .poll(() => page.evaluate(() => window.feudumSession.historyLog.replaying))
                .toBe(false)
        })
        // The replay first takes the table back to where the Move began.
        const from = placesOf(again, One).findIndex((at) => apart(at, seen[0].pieces[One]) < Still)
        expect(from).toBeGreaterThanOrEqual(0)
        await expectWalked(table, again.slice(from), One, roads)
        await expectWalked(table, again.slice(from), Two, [
            road('space.forest.1', 'space.forest.2')
        ])
    },
    [...Widths]
)

async function midWalk(
    table: ScenarioTable,
    target: string,
    then: (types: typeof ActionType, place: string) => void,
    place = ''
): Promise<readonly WalkFrame[]> {
    await table.page.evaluate(
        `window.feudumMidWalk = () => (${then.toString()})(${JSON.stringify(ActionType)}, ${JSON.stringify(place)})`
    )
    const press = table.pick(target).locator('[role="button"]').first()
    return framesOf(table, () => press.dispatchEvent('click'))
}

function expectOneStroke(frames: readonly WalkFrame[], end: Point): void {
    const lastOnItsWay = placesOf(frames, One).findLast((at) => apart(at, end) >= Still)
    assertExists(lastOnItsWay, 'It is seen on its way')
    expect(apart(lastOnItsWay, end)).toBeGreaterThan(Still * 5)
}

const Interruptions: readonly {
    readonly name: string
    /** Runs in the page. */
    readonly stop: (types: typeof ActionType) => void
    readonly takenBack?: true
}[] = [
    {
        name: 'a press on the bare map',
        stop: () => {
            document
                .querySelector('[data-board-surface]')
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        }
    },
    {
        name: 'Undo',
        stop: () => {
            ;[...document.querySelectorAll('button')]
                .find(
                    (one) =>
                        one.checkVisibility() &&
                        (one.getAttribute('aria-label') ?? one.textContent.trim()) === 'Undo'
                )
                ?.click()
        },
        takenBack: true
    },
    {
        name: 'another seat’s Action',
        stop: (types) => {
            void window.feudumFixture.host.send('p2', {
                type: types.DiscardWrit,
                writId: 'writ.mandate.5',
                outOfTurn: true,
                sequenced: true
            })
        }
    },
    {
        name: 'a History step',
        stop: () => {
            ;[
                ...document.querySelectorAll<HTMLButtonElement>(
                    'button[aria-label="step backwards"]'
                )
            ]
                .find((one) => one.checkVisibility())
                ?.click()
        },
        takenBack: true
    }
]

for (const { name, stop, takenBack } of Interruptions) {
    scenario(
        `R-3.7.1, R-2.2 Mid-walk ${name} settles the piece in one stroke`,
        'move-trail-writ',
        async (table) => {
            await table.playCard('Move')
            await table.pressPick(One)
            const [rest] = await framesOf(table, async () => {})
            const frames = await midWalk(table, Desert1, stop)
            const places = placesOf(frames, One)
            expectOneStroke(frames, places[places.length - 1])
            const home = apart(places[places.length - 1], rest.pieces[One]) < Still
            expect(home).toBe(takenBack === true)
            expect(await movesSent(table)).toBe(0)
        },
        [...Widths]
    )
}

const PilferFood = 'pilfer:space.desert.1:space:food'

const stagedNow = (table: ScenarioTable) =>
    table.page.evaluate(() => {
        const { move, layers } = window.feudumSession
        return {
            steps: (move.pick?.trail ?? []).map(({ to }) => to),
            pilfer: move.value('pilfer') !== undefined,
            reads: layers.enlarged !== undefined
        }
    })

const MidWalkPresses: readonly {
    readonly name: string
    readonly fixture: 'move-trail' | 'move-pilfers'
    readonly at: string
    readonly picks?: string
}[] = [
    {
        name: 'a space it reaches next',
        fixture: 'move-trail',
        at: '[data-open-site="space.desert.3"]',
        picks: Desert3
    },
    {
        name: 'a pilfer’s food',
        fixture: 'move-pilfers',
        at: '[data-motion="good:space.desert.1:food"]',
        picks: PilferFood
    },
    { name: 'the empty map', fixture: 'move-trail', at: '[data-board-surface]' },
    { name: 'a region stack', fixture: 'move-trail', at: '[data-open-stack="mountain"]' },
    {
        name: 'a space it does not reach',
        fixture: 'move-trail',
        at: '[data-open-site="space.island.1"]'
    }
]

for (const { name, fixture, at, picks } of MidWalkPresses) {
    scenario(
        `R-3.7.1 Mid-walk a press on ${name} only puts the piece at its end; the next one picks`,
        fixture,
        async (table) => {
            await table.playCard('Move')
            if (fixture === 'move-trail') {
                await table.pressPick(One)
            }
            const frames = await midWalk(
                table,
                Desert1,
                (_, place) => {
                    const under = document.querySelector(place)
                    if (!under) {
                        throw new Error(`The board draws ${place}`)
                    }
                    window.feudumLive = document.querySelectorAll(
                        '[data-board-surface] [data-pick] [role="button"]'
                    ).length
                    const { x, y, width, height } = under.getBoundingClientRect()
                    const press = { clientX: x + width / 2, clientY: y + height / 2 }
                    const hit = document.elementFromPoint(press.clientX, press.clientY)
                    const pressed = hit && under.closest('svg')?.contains(hit) ? hit : under
                    pressed.dispatchEvent(
                        new MouseEvent('click', { ...press, bubbles: true, cancelable: true })
                    )
                },
                at
            )
            const places = placesOf(frames, One)
            const end = places[places.length - 1]
            expectOneStroke(frames, end)
            const lands = places.findLastIndex((one) => apart(one, end) >= Still) + 1
            expect(frames[lands - 1].lit).toBe(0)
            expect(frames[lands].lit).toBeGreaterThan(0)
            expect(await table.page.evaluate(() => window.feudumLive)).toBe(0)
            expect(await stagedNow(table)).toEqual({
                steps: ['space.desert.1'],
                pilfer: false,
                reads: false
            })
            expect(await movesSent(table)).toBe(0)
            if (!picks) {
                return
            }
            await table.pressPick(picks)
            await table.settled()
            const { steps, pilfer } = await stagedNow(table)
            expect(steps.length > 1 || pilfer || (await movesSent(table)) === 1).toBe(true)
        },
        [...Widths]
    )
}

scenario(
    'R-3.7.1 A send the host turns down leaves the draft as it was sent, every piece where it stood',
    'move-reach-three',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        const next = await table.page.evaluate(() => {
            window.feudumFixture.host.refuseNext()
            return (
                document
                    .querySelector('[data-board-surface] [data-pick-role="lit"][data-reach="1"]')
                    ?.getAttribute('data-pick') ?? ''
            )
        })
        const frames = await framesOf(table, () => table.pressPick(next))
        expect(await movesSent(table)).toBe(0)
        const places = placesOf(frames, One)
        const [stood] = places
        const end = places[places.length - 1]
        const { steps } = await stagedNow(table)
        expect(`space:${steps[steps.length - 1]}`).toBe(next)
        expect(apart(stood, end)).toBeGreaterThan(Still * 5)
        const lands = places.findIndex((at) => apart(at, end) < Still)
        expect(lands).toBeGreaterThan(5)
        expect(places.slice(lands).filter((at) => apart(at, end) >= Still)).toEqual([])
        expect(frames[frames.length - 1].trail).toBeGreaterThan(0)
    },
    [...Widths]
)

scenario(
    'R-3.7.3 A last step whose send the host turns down leaves its button on the card, and one press sends',
    'move-reach-three',
    async (table) => {
        const button = table.page.locator('[data-played-send]')
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        const step = await table.page.evaluate(() => {
            window.feudumFixture.host.refuseNext()
            return (
                document
                    .querySelector('[data-board-surface] [data-pick-role="lit"][data-reach="1"]')
                    ?.getAttribute('data-pick') ?? ''
            )
        })
        await expect(button).toHaveCount(0)
        await table.pressPick(step)
        await table.settled()
        expect(await movesSent(table)).toBe(0)
        await expect(button).toBeVisible()
        await table.press(button)
        await table.settled()
        expect(await movesSent(table)).toBe(1)
        await expect(button).toHaveCount(0)
    },
    [...Widths]
)

scenario(
    'R-3.10 A card pressed from the hand whose send the host turns down leaves its button, and one press sends',
    'cards-explore',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.host.refuseNext())
        await table.playCard('Explore')
        const button = table.page.getByRole('button', { name: /^Explore: draw/ })
        await expect(button).toBeVisible()
        await table.press(button)
        await table.settled()
        await expect(table.page.locator('[data-writ-fan]')).toBeVisible()
    },
    [...Widths]
)

scenario(
    'R-3.7.1 Reduced motion places each step at once',
    'move-reach-three',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.playCard('Move')
        const frames = await framesOf(table, () => table.pressPick(Forest3))
        const places = placesOf(frames, One).map(({ x, y }) => `${x.toFixed(0)}:${y.toFixed(0)}`)
        expect(new Set(places).size).toBe(2)
    },
    [...Widths]
)

scenario(
    'R-4.2.3 A ferry’s fare: two coins fly to the crossing as the pawn crosses, −2 under the count',
    'move-ferry',
    async (table) => {
        await table.playCard('Move')
        const press = table.page.locator(
            '[data-way-picture="ferry"] [role="button"], [data-way-picture="ferry"][role="button"]'
        )
        const frames = await framesOf(table, () => table.press(press.first()))
        const steps: Steps = [{ from: 'space.desert.4', to: 'space.desert.5', medium: 'ferry' }]
        await expectWalked(table, frames, One, steps)
        const places = placesOf(frames, One)
        const end = places[places.length - 1]
        const walking = frames.filter(
            (_, index) =>
                apart(places[index], places[0]) > Still && apart(places[index], end) > Still
        )
        const flying = frames.filter(({ coins }) => coins.length > 0)
        expect(Math.max(...frames.map(({ coins }) => coins.length))).toBe(2)
        expect(flying[0].at).toBeLessThan(walking[walking.length - 1].at)
        const line = await table.page.evaluate((all) => window.feudumFixture.roads(all), steps)
        const landing = flying[flying.length - 1].coins[0]
        expect(along(line, landing).off).toBeLessThan(30)
        const before = frames[0].shillings
        const paid = frames.filter(({ shillings }) => shillings === before - 2)
        expect(paid[0].at).toBeLessThan(walking[walking.length - 1].at)
        expect(frames.map(({ shillings }) => shillings).filter((one) => one > before)).toEqual([])
        expect(paid.some(({ tag }) => /^[−-]2$/.test(tag))).toBe(true)
    },
    [...Widths]
)
