import type { BoundingBox, Point } from '@tabletop/common'
import type { Locator } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { enlarged, stepBack, stepForward } from './locators.js'
import { edgeGlow } from './mapPlace.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { foldedWrits, foldBack } from './writSteps.js'

const EverySize: readonly Width[] = [
    'desk',
    'laptop',
    'tablet',
    'phone',
    'upright',
    'sideways',
    'narrow'
]
const Phones: readonly Width[] = ['phone', 'upright', 'sideways', 'narrow']

const strip = ({ page }: ScenarioTable) => page.locator('[data-history-description]')
const words = (table: ScenarioTable) => strip(table).locator('[data-step-words]')
const opens = (table: ScenarioTable) => strip(table).locator('[data-step-opens]')

/** In px of the page. */
interface Seen {
    readonly at: number | undefined
    readonly kind: string | undefined
    readonly view: BoundingBox
    readonly map: BoundingBox
    readonly place?: BoundingBox
    readonly strip?: BoundingBox
    readonly writs?: BoundingBox
    readonly zoomRow?: BoundingBox
    readonly controls: BoundingBox
    readonly upright: boolean
    readonly sideways: boolean
    readonly folded: boolean
    readonly said: string
    readonly cut: boolean
    readonly past: readonly string[]
    readonly broken: number
    readonly spaces: readonly Point[]
}

type Walk = 'steps' | 'entries' | 'drawn' | 'tall'

function walked(table: ScenarioTable, walk: Walk, most: number): Promise<Seen[]> {
    return table.page.evaluate(
        async ({ walk, most }) => {
            const session = window.feudumSession
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            const box = (selector: string): BoundingBox | undefined => {
                const found = [...document.querySelectorAll(selector)].find(
                    (each) => each.getClientRects().length > 0
                )
                if (!found) {
                    return undefined
                }
                const { x, y, width, height } = found.getBoundingClientRect()
                return { x, y, width, height }
            }
            const must = (selector: string): BoundingBox => {
                const found = box(selector)
                if (!found) {
                    throw new Error(`${selector} stands`)
                }
                return found
            }
            const still = async () => {
                await window.feudumFixture.settled()
                let before = ''
                for (let same = 0, frames = 0; same < 4 && frames < 240; frames += 1) {
                    await frame()
                    const now = JSON.stringify([
                        box('[data-board-surface]'),
                        box('[data-board-view]'),
                        box('[data-history-description]')
                    ])
                    same = now === before ? same + 1 : 0
                    before = now
                }
            }
            const look = (): Seen => {
                const own = document.querySelector('[data-history-description]')
                const line = own?.querySelector('[data-step-words]')
                const edge = own?.getBoundingClientRect()
                const past = [
                    ...(own?.querySelectorAll('[data-part], [data-step-seat], [data-step-card]') ??
                        [])
                ].flatMap((part) => {
                    const { left, right, top, bottom } = part.getBoundingClientRect()
                    const out =
                        edge &&
                        (left < edge.left - 1 ||
                            right > edge.right + 1 ||
                            top < edge.top - 1 ||
                            bottom > edge.bottom + 1)
                    return out ? [part.getAttribute('data-part') ?? 'seat or card'] : []
                })
                const broken = [...(own?.querySelectorAll('[data-row]') ?? [])].filter((row) => {
                    const middles = [...row.children].map((part) => {
                        const { top, bottom } = part.getBoundingClientRect()
                        return (top + bottom) / 2
                    })
                    return Math.max(...middles) - Math.min(...middles) > 4
                }).length
                return {
                    broken,
                    at: session.currentAction?.index,
                    kind: session.currentAction?.type,
                    view: must('[data-board-view]'),
                    map: must('[data-board-surface]'),
                    place: box('[data-step-place]'),
                    strip: box('[data-history-description]'),
                    writs: box('[data-step-place] :is([data-writs-fold], [data-flat-writs])'),
                    zoomRow: box('[data-board-view] [data-zoom-row]'),
                    controls: must('[data-turn-controls]'),
                    upright: document.querySelector('[data-phone="upright"]') !== null,
                    sideways: document.querySelector('[data-phone="sideways"]') !== null,
                    folded: document.querySelector('[data-step-place] [data-writs-fold]') !== null,
                    said: line?.textContent?.trim() ?? '',
                    cut: own?.querySelector('[data-step-opens]') !== null && own !== null,
                    past,
                    spaces: (session.stepPicture?.spaces ?? []).map((id) => {
                        const { x, y, width, height } = must(`[data-open-site="${id}"]`)
                        return { x: x + width / 2, y: y + height / 2 }
                    })
                }
            }
            await still()
            const seen = [look()]
            const last = session.actions.length - 1
            const stops =
                walk === 'steps'
                    ? Array.from({ length: most }, (_, back) => last - 1 - back)
                    : session.historyLog.entries
                          .flatMap((entry) => ('jumpIndex' in entry ? [entry.jumpIndex] : []))
                          .filter((at) => at < last)
                          .toReversed()
            for (const at of stops) {
                if (seen.length > most) {
                    break
                }
                await session.history.goToActionIndex(at, { exact: true })
                if (walk === 'drawn') {
                    await window.feudumFixture.settled()
                    if (!session.stepPicture?.spaces.length) {
                        continue
                    }
                }
                if (walk === 'tall') {
                    await window.feudumFixture.settled()
                    if ((session.stepPicture?.rows.length ?? 0) < 3) {
                        continue
                    }
                }
                await still()
                seen.push(look())
            }
            return seen
        },
        { walk, most }
    )
}

const foot = ({ y, height }: BoundingBox) => y + height
const right = ({ x, width }: BoundingBox) => x + width
const overlap = (one: BoundingBox, other: BoundingBox) =>
    Math.min(right(one), right(other)) - Math.max(one.x, other.x) > 0.5 &&
    Math.min(foot(one), foot(other)) - Math.max(one.y, other.y) > 0.5

function expectMapHeld([live, ...steps]: readonly Seen[]) {
    for (const { view, map, controls, at, kind } of steps) {
        const which = `${kind} at ${at}`
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(
                Math.abs(view[side] - live.view[side]),
                `${which}: the view's ${side}`
            ).toBeLessThan(1)
        }
        expect(map.width / live.map.width, `${which}: the map's size`).toBeCloseTo(1, 2)
        expect(foot(controls), `${which}: the band over the map`).toBeLessThanOrEqual(view.y + 1)
    }
}

function expectStripInPlace(steps: readonly Seen[]) {
    for (const step of steps) {
        const {
            strip: own,
            place,
            view,
            map,
            upright,
            sideways,
            folded,
            writs,
            zoomRow,
            past,
            broken,
            at,
            kind
        } = step
        const which = `${kind} at ${at}`
        if (!own) {
            continue
        }
        expect(place, which).toBeDefined()
        if (!place) {
            continue
        }
        const head = upright ? foot(map) : Math.max(foot(view), place.y)
        expect(own.y, `${which}: under the map`).toBeGreaterThanOrEqual(head - 1)
        expect(foot(own), `${which}: over the page's foot`).toBeLessThanOrEqual(foot(place) + 1)
        expect(own.x, which).toBeGreaterThanOrEqual(place.x - 1)
        expect(right(own), which).toBeLessThanOrEqual(right(place) + 1)
        expect(writs !== undefined && overlap(own, writs), `${which}: clear of the writs`).toBe(
            false
        )
        if (folded && writs) {
            expect(writs.x - right(own), `${which}: beside the folded writs`).toBeLessThan(16)
        }
        expect(
            zoomRow !== undefined && overlap(own, zoomRow),
            `${which}: clear of the zoom row`
        ).toBe(false)
        expect(past, `${which}: nothing past its edge`).toEqual([])
        if (sideways) {
            expect(broken, `${which}: no row broken`).toBe(0)
        }
    }
}

for (const walk of ['steps', 'entries'] as const) {
    scenario(
        `R-X.2 a recorded game of five seats, back by ${walk}: the map keeps the live table's place and size, and the strip stands whole in its own place`,
        'log-whole-game',
        async (table) => {
            const seen = await walked(table, walk, walk === 'steps' ? 90 : 70)
            const steps = seen.slice(1)
            expect(steps.filter(({ strip }) => strip).length).toBeGreaterThan(40)
            expectMapHeld(seen)
            expectStripInPlace(steps)
            for (const { said } of steps) {
                expect(said).not.toMatch(/\b(forest|desert|island|sea|mountain|badlands) \d/i)
            }
        },
        EverySize
    )
}

scenario(
    'R-X.2 stepped back from a turn of its own, and from another seat’s: the same',
    'log-turn',
    async (table) => {
        const { page } = table
        for (const whose of ['own', 'watched', 'spectator'] as const) {
            if (whose === 'watched') {
                await page.evaluate(() => {
                    const { host, show } = window.feudumFixture
                    const other = host.order.find((id) => !host.state.activePlayerIds.includes(id))
                    return show(other ?? '')
                })
            }
            if (whose === 'spectator') {
                await page.evaluate(() => window.feudumFixture.showSpectator())
            }
            await table.settled()
            const seen = await walked(table, 'steps', 25)
            expectStripInPlace(seen.slice(1))
            const sideways =
                (await page.locator('.feudum-table').getAttribute('data-phone')) === 'sideways'
            // Held sideways a watched map runs down over the place, so a step takes its room from
            // it.
            expectMapHeld(sideways && whose !== 'own' ? seen.slice(1) : seen)
        }
    },
    EverySize
)

scenario(
    'S70 in full screen the map keeps its size as the table steps back, and the strip stands at its foot, clear of the zoom row, and of the stacks on a desk',
    'log-turn',
    async (table) => {
        const { page } = table
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await table.settled()
        const [live, ...steps] = await walked(table, 'steps', 12)
        const stacks = await page.locator('[data-stack]').evaluateAll((all) =>
            all.map((stack) => {
                const { x, y, width, height } = stack.getBoundingClientRect()
                return { x, y, width, height }
            })
        )
        for (const { map, strip: own, zoomRow, writs, past, at } of steps) {
            expect(map.width / live.map.width, `the map's size at ${at}`).toBeCloseTo(1, 2)
            if (own) {
                expect(zoomRow !== undefined && overlap(own, zoomRow)).toBe(false)
                expect(writs !== undefined && overlap(own, writs)).toBe(false)
                expect(past).toEqual([])
            }
        }
        expect(steps.filter(({ strip }) => strip).length).toBeGreaterThan(6)
        if (!table.phone) {
            const [own] = steps.flatMap(({ strip }) => strip ?? [])
            expect(stacks.filter((stack) => overlap(own, stack))).toEqual([])
        }
        await table.press(page.getByRole('button', { name: 'Exit full screen' }))
        await table.settled()
        await expect(page.locator('[data-step-place]')).toHaveCount(1)
    },
    ['desk', 'laptop', 'tablet', 'upright', 'sideways', 'narrow']
)

const SidewaysPiece = 26
const DawnPiece = 22

/** In px. */
const sizeOfPieces = (own: Locator) =>
    own
        .locator('[data-step-rows] [data-part]')
        .first()
        .evaluate((part) => Number.parseFloat(getComputedStyle(part).getPropertyValue('--s')))

async function lastOf(table: ScenarioTable, type: ActionType) {
    const at = await table.page.evaluate(
        (type) =>
            window.feudumSession.actions
                .flatMap((action, index) => (action.type === type ? [index] : []))
                .at(-1),
        type
    )
    expect(at, `the game has a ${type}`).toBeDefined()
    await stepTo(table, at)
    const own = strip(table)
    return {
        strip: await boxOf(own),
        view: await boxOf(table.page.locator('[data-board-view]')),
        zoomRow: await boxOf(table.page.locator('[data-board-view] [data-zoom-row]')),
        piece: await sizeOfPieces(own)
    }
}

scenario(
    'R-X.2 held sideways a step’s rows stand side by side before their pieces shrink: a dawn, watched too, and a move in full screen',
    'log-turn',
    async (table) => {
        const { page } = table
        // The least phone's place is too narrow for a dawn at its largest beside the writs.
        const narrow = (page.viewportSize()?.width ?? 0) < 700
        const dawn = await lastOf(table, ActionType.BeginDawn)
        expect(dawn.strip.y).toBeGreaterThanOrEqual(foot(dawn.view) - 1)
        expect(dawn.piece).toBe(narrow ? 18 : DawnPiece)
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await table.settled()
        const move = await lastOf(table, ActionType.Move)
        expect(overlap(move.strip, move.zoomRow)).toBe(false)
        expect(move.piece).toBe(SidewaysPiece)
        await table.press(page.getByRole('button', { name: 'Exit full screen' }))
        await page.evaluate(() => window.feudumFixture.showSpectator())
        await table.settled()
        const watched = await lastOf(table, ActionType.BeginDawn)
        expect(watched.strip.y).toBeGreaterThanOrEqual(foot(watched.view) - 1)
        // Watching, its place is the least a step takes: the dawn's seven rows want more.
        expect(watched.piece).toBe(19)
    },
    ['sideways', 'narrow']
)

for (const whose of ['own', 'spectator'] as const) {
    scenario(
        `R-X.2 a step of three rows or more stands whole under the map on a phone, no row broken held sideways (${whose})`,
        'log-turn',
        async (table) => {
            if (whose === 'spectator') {
                await table.page.evaluate(() => window.feudumFixture.showSpectator())
                await table.settled()
            }
            const seen = await walked(table, 'tall', 40)
            expect(seen.length).toBeGreaterThan(8)
            // No way holds a round's end of eight changed ranks whole beside the least phone's
            // writs.
            const narrow = table.page.viewportSize()?.width === 667
            const longest = seen.slice(1).filter(({ broken, sideways }) => sideways && broken > 0)
            expect(longest.length).toBeLessThanOrEqual(narrow ? 2 : 0)
            expectStripInPlace(seen.slice(1).filter((step) => !longest.includes(step)))
        },
        Phones
    )
}

for (const [fixture, widths] of [
    ['log-whole-game', ['laptop', 'tablet', 'sideways', 'narrow']],
    ['log-long-names', EverySize]
] as const) {
    scenario(
        `R-X.2 a sentence too long for the strip is cut; a press opens it whole over the map’s foot and folds it again (${fixture})`,
        fixture,
        async (table) => {
            const { page } = table
            const seen = await walked(table, 'entries', 60)
            const cut = seen.filter((step) => step.cut)
            const [longest] = cut.toSorted((a, b) => b.said.length - a.said.length)
            expect(longest, 'some sentence is too long').toBeDefined()
            await page.evaluate(
                (at) => window.feudumSession.history.goToActionIndex(at ?? 0, { exact: true }),
                longest.at
            )
            await table.settled()
            const folded = await boxOf(strip(table))
            await expect(opens(table)).toHaveAttribute('aria-expanded', 'false')
            await opens(table).click({ position: { x: 6, y: folded.height - 6 } })
            await expect(opens(table)).toHaveAttribute('aria-expanded', 'true')
            const whole = await boxOf(strip(table))
            expect(whole.y).toBeLessThan(folded.y)
            expect(Math.abs(foot(whole) - foot(folded))).toBeLessThan(1)
            await expect(words(table)).not.toHaveAttribute('aria-hidden', 'true')
            const hidden = await words(table).evaluate((line) => [
                line.scrollWidth - line.clientWidth,
                line.scrollHeight - line.clientHeight
            ])
            expect(Math.max(...hidden)).toBeLessThanOrEqual(1)
            expect(whole.y).toBeGreaterThan(0)
            await opens(table).click({ position: { x: 6, y: whole.height - 6 } })
            await expect(opens(table)).toHaveAttribute('aria-expanded', 'false')
            expect(await boxOf(strip(table))).toEqual(folded)
            await opens(table).click({ position: { x: 6, y: folded.height - 6 } })
            await table.press(stepBack(page))
            await table.settled()
            await expect(words(table)).not.toHaveAttribute('data-whole', '')
        },
        widths
    )
}

async function stepTo(table: ScenarioTable, at: number | undefined) {
    await table.page.evaluate(
        (at) => window.feudumSession.history.goToActionIndex(at ?? 0, { exact: true }),
        at
    )
    await table.settled()
    await table.boardAtRest()
}

/** In board units. */
const Reach = 85
const TableWidth = 2388
/** In px. */
const Padding = 12
const ZoomRowBand = 44

function around(spaces: readonly Point[], scale: number): BoundingBox {
    const [xs, ys] = [spaces.map(({ x }) => x), spaces.map(({ y }) => y)]
    const reach = Reach * scale
    const [x, y] = [Math.min(...xs) - reach, Math.min(...ys) - reach]
    return { x, y, width: Math.max(...xs) + reach - x, height: Math.max(...ys) + reach - y }
}

const inside = (box: BoundingBox, view: BoundingBox, from: number, band: number) =>
    box.x >= view.x + from &&
    right(box) <= right(view) - from &&
    box.y >= view.y + from &&
    foot(box) <= foot(view) - from - band

scenario(
    'R-X.2 the map slides to a step only as far as brings its spaces in whole; in view already, or with none, it stays',
    'log-whole-game',
    async (table) => {
        const seen = await walked(table, 'drawn', 40)
        const told = { slid: 0 }
        for (const [at, step] of seen.entries()) {
            const before = seen.at(at - 1)
            if (at === 0 || !before) {
                continue
            }
            const which = `${step.kind} at ${step.at}`
            const moved = Math.hypot(step.map.x - before.map.x, step.map.y - before.map.y)
            const scale = step.map.width / TableWidth
            const now = around(step.spaces, scale)
            const then = {
                ...now,
                x: now.x + before.map.x - step.map.x,
                y: now.y + before.map.y - step.map.y
            }
            if (inside(then, step.view, Padding, ZoomRowBand)) {
                expect(moved, `${which}: in view already`).toBeLessThan(1)
            } else if (
                now.width <= step.view.width - 2 * Padding &&
                now.height <= step.view.height - 2 * Padding - ZoomRowBand
            ) {
                // By the table's own edge a space stands closer to the view's.
                expect(inside(now, step.view, -1, 0), `${which}: in whole`).toBe(true)
                told.slid += moved > 1 ? 1 : 0
            }
        }
        expect(told.slid).toBeGreaterThan(3)

        const drawn = seen.slice(1).filter(({ spaces }) => spaces.length === 1)
        const start = await table.page.evaluate(
            () =>
                window.feudumSession.historyLog.entries.flatMap((entry) =>
                    entry.kind === 'round' ? [entry.jumpIndex] : []
                )[0]
        )
        expect(start, 'a round’s start, with nothing to show').toBeDefined()
        for (const { at } of drawn.slice(0, 5)) {
            await stepTo(table, at)
            const stood = await boxOf(table.page.locator('[data-board-surface]'))
            for (const next of [start, at]) {
                await stepTo(table, next)
                const now = await boxOf(table.page.locator('[data-board-surface]'))
                expect(Math.hypot(now.x - stood.x, now.y - stood.y), `${at}, ${next}`).toBeLessThan(
                    1
                )
            }
        }
    },
    Phones
)

scenario(
    'R-X.2 two spaces no view holds at once: the map keeps its size, and an edge glows for the one it doesn’t show',
    'log-whole-game',
    async (table) => {
        const [far, across] = await table.page.evaluate(async () => {
            const session = window.feudumSession
            const middleOf = (id: string) => {
                const box = document
                    .querySelector(`[data-open-site="${id}"]`)
                    ?.getBoundingClientRect()
                return box ? box.x + box.width / 2 : 0
            }
            const ends = session.historyLog.entries.flatMap((entry) =>
                'jumpIndex' in entry ? [entry.jumpIndex] : []
            )
            let furthest: [number, number] = [0, 0]
            for (const at of ends) {
                await session.history.goToActionIndex(at, { exact: true })
                await window.feudumFixture.settled()
                const middles = (session.stepPicture?.spaces ?? []).map(middleOf)
                const apart = Math.max(...middles) - Math.min(...middles)
                if (apart > furthest[1]) {
                    furthest = [at, apart]
                }
            }
            return furthest
        })
        const view = await boxOf(table.page.locator('[data-board-view]'))
        expect(across, 'the game has such a step').toBeGreaterThan(view.width)
        await stepTo(table, far)
        await expect(edgeGlow(table).first()).toBeVisible()
    },
    ['phone', 'upright']
)

/** The least of it, in px. */
const roomRound = ({ page }: ScenarioTable) =>
    page.evaluate(() => {
        const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
        return (window.feudumSession.stepPicture?.spaces ?? []).map((id) => {
            const space = document
                .querySelector(`[data-open-site="${id}"]`)
                ?.getBoundingClientRect()
            return view && space
                ? Math.min(
                      space.left - view.left,
                      view.right - space.right,
                      space.top - view.top,
                      view.bottom - space.bottom
                  )
                : -Infinity
        })
    })

const seatActs = ({ page }: ScenarioTable) =>
    page.evaluate(async (type) => {
        const { host, settled } = window.feudumFixture
        const [seat] = host.state.activePlayerIds
        const kind = host.state.players.find(({ playerId }) => playerId === seat)?.hand[0]
        await host.send(seat, { type, kind })
        await settled()
        return seat
    }, ActionType.ForfeitCard)

scenario(
    'R-X.2 a map a finger slid away stays till the next step, whatever settles the table meanwhile; the next brings its own spaces in',
    'log-turn',
    async (table) => {
        const { page } = table
        const surface = page.locator('[data-board-surface]')
        const own = await seatActs(table)
        const seen = await walked(table, 'drawn', 16)
        const ones = seen.slice(1).filter(({ spaces }) => spaces.length === 1)
        const [one] = ones
        expect(one, 'a step on one space').toBeDefined()
        await stepTo(table, one.at)
        await table.boardAtRest()
        const before = await boxOf(surface)
        const view = await boxOf(page.locator('[data-board-view]'))
        const toLeft = one.spaces[0].x < view.x + view.width / 2
        await table.touchPan(toLeft ? -view.width * 0.6 : view.width * 0.6, 0)
        await table.boardAtRest()
        const slid = await boxOf(surface)
        expect(Math.abs(slid.x - before.x)).toBeGreaterThan(20)
        const stays = async (which: string) => {
            await table.settled()
            await table.boardAtRest()
            const now = await boxOf(surface)
            expect(Math.abs(now.x - slid.x), which).toBeLessThan(1)
            expect(Math.abs(now.y - slid.y), which).toBeLessThan(1)
        }
        const [left] = await roomRound(table)
        expect(left, 'the space is out of view').toBeLessThan(0)
        await stays('nothing done')

        await table.press(foldedWrits(table))
        await expect(page.locator('[data-writs-open]')).toBeVisible()
        await table.press(foldBack(table))
        await stays('the writs read and folded')

        expect(await seatActs(table), 'another seat acts').not.toBe(own)
        await stays('another seat’s Action')

        const next = ones.slice(1).find(({ spaces }) => {
            const x = spaces[0].x - one.spaces[0].x
            return Math.abs(x) > 40
        })
        expect(next, 'a step on another space').toBeDefined()
        await stepTo(table, next?.at)
        await table.settled()
        await table.boardAtRest()
        const [room] = await roomRound(table)
        expect(room, 'the next step’s space, whole in view').toBeGreaterThan(0)
    },
    Phones
)

for (const change of ['full screen', 'turned'] as const) {
    scenario(
        `S70 stepped back first, then ${change}: the live table comes back as large as it is without a step back`,
        'log-turn',
        async (table) => {
            const { page } = table
            const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
            const swap = async (to: 'changed' | 'back') => {
                if (change === 'turned') {
                    await page.setViewportSize(
                        to === 'changed' ? { width: height, height: width } : { width, height }
                    )
                } else {
                    const name = to === 'changed' ? 'Enter full screen' : 'Exit full screen'
                    // By its key: the live hand lies over the button in full screen.
                    await page.getByRole('button', { name }).press('Enter')
                }
                await atRest()
            }
            const atRest = async () => {
                await table.settled()
                await table.boardAtRest()
            }
            const boxes = async () => ({
                map: await boxOf(page.locator('[data-board-surface]')),
                view: await boxOf(page.locator('[data-board-view]'))
            })
            const same = (
                now: Awaited<ReturnType<typeof boxes>>,
                then: typeof now,
                which: string
            ) => {
                expect(now.map.width / then.map.width, `${which}: the map's size`).toBeCloseTo(1, 2)
                for (const side of ['y', 'width', 'height'] as const) {
                    expect(
                        Math.abs(now.view[side] - then.view[side]),
                        `${which}: the view's ${side}`
                    ).toBeLessThan(1)
                }
            }
            await atRest()
            const live = await boxes()
            await swap('changed')
            const changed = await boxes()
            await swap('back')
            same(await boxes(), live, 'there and back')

            const step = async () => {
                await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
                await atRest()
            }
            const leave = async () => {
                await page.evaluate(() => window.feudumSession.history.goToEnd())
                await atRest()
            }
            const place = async () => (await boxOf(page.locator('[data-step-place]'))).height
            await step()
            await swap('changed')
            const reckoned = await place()
            await leave()
            same(await boxes(), changed, 'left once changed')
            await step()
            same(await boxes(), changed, 'and stepped back again')
            if (change === 'full screen') {
                expect(Math.abs((await place()) - reckoned)).toBeLessThan(10)
            }
            await swap('back')
            await leave()
            same(await boxes(), live, 'left once back')
        },
        change === 'turned' ? ['upright', 'sideways'] : ['desk', 'upright', 'sideways', 'narrow']
    )
}

scenario(
    'R-X.2 a phone turned while the sentence stands open: the pieces are as large as with it folded',
    'log-long-names',
    async (table) => {
        const { page } = table
        const piece = () => sizeOfPieces(strip(table))
        const seen = await walked(table, 'drawn', 12)
        const long = seen.slice(1).find(({ cut }) => cut)
        expect(long, 'a sentence is cut').toBeDefined()
        await stepTo(table, long?.at)
        const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
        await opens(table).click({ position: { x: 6, y: 6 } })
        await expect(opens(table)).toHaveAttribute('aria-expanded', 'true')
        const before = await piece()
        for (const turned of [
            { width: height, height: width },
            { width, height }
        ]) {
            await page.setViewportSize(turned)
            await table.settled()
            await table.boardAtRest()
            const open = await piece()
            if ((await opens(table).getAttribute('aria-expanded')) === 'true') {
                await opens(table).click({ position: { x: 6, y: 6 } })
            }
            const folded = await boxOf(strip(table))
            expect(open).toBeCloseTo(await piece(), 0)
            await opens(table).click({ position: { x: 6, y: folded.height - 6 } })
        }
        expect(await piece()).toBeCloseTo(before, 0)
        expect(before).toBeGreaterThan(13)
    },
    ['sideways']
)

scenario(
    'R-5.1, R-4.4.4 One screen for all seats, stepped back: the strip is word for word and piece for piece that of the seat whose turn it is',
    'log-turn',
    async (table) => {
        const { page } = table
        const stripsBack = () =>
            page.evaluate(async () => {
                const session = window.feudumSession
                const last = session.actions.length - 1
                const strips: string[] = []
                for (let back = 1; back <= 60; back += 1) {
                    await session.history.goToActionIndex(last - back, { exact: true })
                    await window.feudumFixture.settled()
                    const own = document.querySelector('[data-history-description]')
                    // Svelte's own comments, and names it numbers, are no part of what is told.
                    strips.push(
                        (own?.outerHTML ?? '')
                            .replace(/<!--.*?-->/g, '')
                            .replace(/(id|href|clip-path|mask|fill)="[^"]*"/g, '')
                    )
                }
                return strips
            })
        const live = await page.evaluate(() => window.feudumFixture.host.state.activePlayerIds[0])
        await page.evaluate((live) => window.feudumFixture.show(live), live)
        await table.settled()
        const own = await stripsBack()
        await page.evaluate(() => window.feudumFixture.showAll())
        await table.settled()
        const shared = await stripsBack()
        expect(own.filter((each) => each !== '').length).toBeGreaterThan(40)
        expect(shared).toEqual(own)
    },
    ['desktop', 'phone']
)

scenario(
    'R-5.1, R-4.4.4 another seat’s writs drawn, kept and discarded show their backs alone, and a spectator is told as little',
    'log-whole-game',
    async (table) => {
        const { page } = table
        for (const who of ['spectator', 'all'] as const) {
            await page.evaluate(
                (who) =>
                    who === 'all'
                        ? window.feudumFixture.showAll()
                        : window.feudumFixture.showSpectator(),
                who
            )
            await table.settled()
            const told = await page.evaluate(
                async (types) => {
                    const session = window.feudumSession
                    const at = session.actions.flatMap(({ type, index }) =>
                        types.some((one) => one === type) && index !== undefined ? [index] : []
                    )
                    const strips = []
                    for (const index of at.slice(-12)) {
                        await session.history.goToActionIndex(index, { exact: true })
                        await window.feudumFixture.settled()
                        const own = document.querySelector('[data-history-description]')
                        strips.push({
                            said: own?.outerHTML ?? ''
                        })
                    }
                    return strips
                },
                [
                    ActionType.Explore,
                    ActionType.KeepWrits,
                    ActionType.DiscardWrit,
                    ActionType.FinaliseHand
                ]
            )
            expect(told.length).toBeGreaterThan(8)
            for (const { said } of told) {
                expect(said).not.toMatch(/writ\.(?!back)|Mandate \d|charter|pouch/i)
            }
        }
    }
)

for (const [fixture, scored] of [
    ['end-two', true],
    ['end-won', true],
    ['end-four', true],
    ['end-five', true],
    ['end-called', false],
    ['end-conceded', false]
] as const) {
    scenario(
        `R-6.2, R-6.3 ${fixture}: the live table has the end, and one step back the strip has its place`,
        fixture,
        async (table) => {
            const { page } = table
            const view = await boxOf(page.locator('[data-board-view]'))
            await expect(strip(table)).toHaveCount(0)
            await table.press(stepBack(page))
            await table.settled()
            await expect(page.locator('[data-end-table]')).toHaveCount(0)
            await expect(strip(table)).toHaveCount(1)
            await expect(words(table)).not.toHaveText(/^$/)
            const back = await boxOf(page.locator('[data-board-view]'))
            expect(Math.abs(back.height - view.height)).toBeLessThan(1)
            for (let on = 0; on < 3 && (await strip(table).count()) > 0; on += 1) {
                await table.press(stepForward(page))
                await table.settled()
            }
            await expect(strip(table)).toHaveCount(0)
            if (scored) {
                await expect(page.locator('[data-end-table]')).toHaveCount(1)
            }
        },
        ['desk', 'upright', 'sideways']
    )
}

scenario(
    'Contract, Card preview: the strip’s small card is read by a press, and the seat’s own writs are read and none is raised',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await page.evaluate(async (type) => {
            const session = window.feudumSession
            const at = session.actions.findLast((action) => action.type === type)?.index
            await session.history.goToActionIndex(at ?? 0, { exact: true })
        }, ActionType.Influence)
        await table.settled()
        const card = strip(table).locator('[data-step-card] [role="button"]')
        if (table.phone) {
            // A finger's 44 px, though the card is drawn smaller.
            const { x, y, width, height } = await boxOf(card)
            expect(width).toBeLessThan(44)
            const [atX, atY] = [x + width / 2, y + height / 2]
            for (const [dx, dy] of [
                [-21, 0],
                [21, 0],
                [0, -21],
                [0, 21]
            ]) {
                const reads = await card.evaluate(
                    (own, [x, y]) => own.contains(document.elementFromPoint(x, y)),
                    [atX + dx, atY + dy]
                )
                expect(reads, `${dx}, ${dy} of its middle`).toBe(true)
            }
        }
        await table.press(card)
        await expect(enlarged(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(enlarged(page)).toHaveCount(0)

        await expect(page.locator('[data-bottom-hand], [data-played-in-hand]')).toHaveCount(0)
        if ((await foldedWrits(table).count()) > 0) {
            await table.press(foldedWrits(table))
            await expect(page.locator('[data-writs-open]')).toBeVisible()
            await expect(strip(table)).toHaveCount(0)
            await table.press(foldBack(table))
        }
        await expect(strip(table)).toBeVisible()
        await expect(page.locator('[data-raised-writ]')).toHaveCount(0)
    },
    ['desk', 'tablet', 'upright', 'sideways']
)
