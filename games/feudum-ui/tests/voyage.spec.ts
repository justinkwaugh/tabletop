import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { meets } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { expectUndoEndedByTheDraw, watchUndo } from './undoWatch.js'
import { playMoveAgain, repeatMove, voyageChipPress, voyageCross, voyageDisc } from './voyages.js'

const Held: readonly Width[] = ['desk', 'tablet', 'phone', 'upright', 'sideways', 'narrow']
const Drawn: readonly Width[] = ['desk', 'phone', 'sideways', 'narrow']

const ChipPixels = { desk: 30, phone: 44 } as const
const RiseUnits = 7

const middleOf = ({ x, y, width, height }: BoundingBox): Point => ({
    x: x + width / 2,
    y: y + height / 2
})

const within = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x &&
    box.y >= view.y &&
    box.x + box.width <= view.x + view.width &&
    box.y + box.height <= view.y + view.height

const shapeOf = (shape: Locator): Promise<BoundingBox> =>
    shape.evaluate((one) => {
        const { x, y, width, height } = one.getBoundingClientRect()
        return { x, y, width, height }
    })

const holdOf = (table: ScenarioTable) =>
    table.page.locator('.feudum-table').getAttribute('data-phone')

scenario(
    'R-3.7.5 Contract, Follow-ups: the voyage’s chip is the seat’s disc and its word, by space 1, whole in the view with its red cross',
    'voyage-repeat',
    async (table) => {
        await repeatMove(table)
        const { view, scale } = await mapPlace(table)
        const pick = table.pick('voyage:1')
        const chip = table.chip('voyage:1')
        await expect(chip).toHaveAttribute('aria-label', 'Voyage space 1')
        await expect(chip.locator('[data-chip-word]')).toHaveText('Voyage')
        await expect(chip.locator('svg').filter({ has: table.page.locator('circle') })).toHaveCount(
            1
        )

        const hold = await holdOf(table)
        const drawn = {
            ring: pick.locator(':scope > rect').first(),
            pill: chip.locator(':scope > rect').first(),
            cross: voyageCross(table).locator('circle').first()
        }
        for (const [what, part] of Object.entries(drawn)) {
            expect(within(await boxOf(part), view), `${what} is whole in the view`).toBe(true)
        }
        const [ring, pill, cross] = await Promise.all(
            [drawn.ring, drawn.pill, drawn.cross].map(shapeOf)
        )
        expect(pill.height).toBeCloseTo(hold ? ChipPixels.phone : ChipPixels.desk, 0)
        expect(middleOf(pill).x).toBeCloseTo(middleOf(ring).x, 0)
        expect(cross.x).toBeGreaterThan(pill.x + pill.width)
        expect(middleOf(cross).y).toBeCloseTo(middleOf(pill).y, 0)

        // Over its space where the table has the room for it, and under it on a phone held
        // sideways.
        const rise = RiseUnits * scale
        const over = ring.y - rise - pill.height
        const tableTop = (await boxOf(table.page.locator('[data-board-surface]'))).y
        const stands = hold !== 'sideways' && over >= tableTop ? over : ring.y + ring.height + rise
        expect(Math.abs(pill.y - stands)).toBeLessThan(1.5)
        if (table.page.viewportSize()?.width === 1440) {
            expect(pill.y + pill.height).toBeLessThan(ring.y)
        }
    },
    Held
)

interface CopyFrame extends Point {
    readonly at: number
    readonly free: number
}

scenario(
    'R-3.7.5 Contract, Animation plan: the disc slides from the plate to its space in 0.7 s, and is off the plate’s count as it leaves',
    'voyage-repeat',
    async (table) => {
        await repeatMove(table)
        await table.boardAtRest()
        const cell = table.page.locator('[data-plate-cell="discs"]')
        const held = Number(await cell.getAttribute('data-plate-count'))
        const from = middleOf(await boxOf(cell))
        await table.page.evaluate(() => {
            const seen: CopyFrame[] = []
            Object.assign(window, { voyageDiscFrames: seen })
            const sample = () => {
                const side = document.querySelector('[data-flight-face="disc"]')
                if (side && getComputedStyle(side).visibility === 'visible') {
                    const { x, y, width, height } = side.getBoundingClientRect()
                    const plate = document.querySelector('[data-plate-cell="discs"]')
                    seen.push({
                        at: performance.now(),
                        x: x + width / 2,
                        y: y + height / 2,
                        free: Number(plate?.getAttribute('data-plate-count'))
                    })
                }
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        })
        await table.press(voyageChipPress(table))
        const frames = await table.page.evaluate((): CopyFrame[] =>
            Reflect.get(window, 'voyageDiscFrames')
        )
        await expect(voyageDisc(table)).toHaveCount(1)
        const last = frames[frames.length - 1]
        const moving = frames.filter(({ x, y }) => Math.hypot(x - last.x, y - last.y) > 0.5)
        const seconds = (moving[moving.length - 1].at - moving[0].at) / 1000
        expect(seconds).toBeGreaterThan(0.58)
        expect(seconds).toBeLessThan(0.85)
        expect(Math.hypot(frames[0].x - from.x, frames[0].y - from.y)).toBeLessThan(60)
        expect(new Set(moving.slice(2).map(({ free }) => free))).toEqual(new Set([held - 1]))
    },
    Drawn
)

interface DealFrame {
    readonly surface: string
    readonly writs: readonly BoundingBox[]
    readonly flying: readonly BoundingBox[]
    readonly cards: readonly BoundingBox[]
    readonly undo: boolean
    readonly keeping: boolean
}

async function watchDeal(page: Page): Promise<void> {
    await page.evaluate(() => {
        const seen: DealFrame[] = []
        Object.assign(window, { voyageDeal: seen })
        const boxes = (selector: string) =>
            [...document.querySelectorAll(selector)]
                .filter((one) => getComputedStyle(one).visibility === 'visible')
                .map((one) => {
                    const { x, y, width, height } = one.getBoundingClientRect()
                    return { x, y, width, height }
                })
                .filter(({ width }) => width > 0)
        const sample = () => {
            const [table] = boxes('[data-board-surface]')
            seen.push({
                surface: [table.x, table.y, table.width, table.height]
                    .map((value) => value.toFixed(1))
                    .join(' '),
                writs: boxes('[data-writ-fan] [data-writ-offer] > button'),
                flying: boxes('[data-flight-face="writ"]'),
                cards: boxes('[data-played-in-hand] [data-played-card]'),
                undo: [...document.querySelectorAll('button')].some(
                    ({ textContent }) => textContent?.trim() === 'Undo'
                ),
                keeping: window.feudumSession.gameState.machineState === 'KeepingWrits'
            })
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    })
}

const dealSeen = (page: Page) =>
    page.evaluate((): DealFrame[] => JSON.parse(JSON.stringify(Reflect.get(window, 'voyageDeal'))))

scenario(
    'R-X.2 R-3.7.5 a voyage’s draw: Undo takes no press from the first writ in the air on',
    'voyage-advance',
    async (table) => {
        await playMoveAgain(table)
        const step = table.pick('space:space.forest.2').locator('[role="button"]').first()
        await table.panTo(step)
        await table.boardAtRest()
        await watchUndo(table.page)
        await table.press(step)
        await expect(table.page.locator('[data-writ-fan] [data-writ-offer]')).toHaveCount(2)
        await expectUndoEndedByTheDraw(table.page)
    }
)

scenario(
    'R-3.7.5 Contract, Playing a card: a voyage’s two writs rise from its disc’s space to lie over the map, clear of the played cards, the map still, and none is undone',
    'voyage-advance',
    async (table) => {
        await playMoveAgain(table)
        const step = table.pick('space:space.forest.2').locator('[role="button"]').first()
        await table.panTo(step)
        await table.boardAtRest()
        await watchDeal(table.page)
        await table.press(step)
        const writs = table.page.locator('[data-writ-fan] [data-writ-offer]')
        await expect(writs).toHaveCount(2)
        await expect(table.undo()).toHaveCount(0)
        const { view } = await mapPlace(table)
        const space = middleOf(await boxOf(voyageDisc(table)))
        const rising = (await dealSeen(table.page)).filter(({ flying }) => flying.length > 0)
        expect(rising.length).toBeGreaterThan(5)
        // An end past the view stands at the view's edge.
        const edge = {
            x: Math.min(Math.max(space.x, view.x), view.x + view.width),
            y: Math.min(Math.max(space.y, view.y), view.y + view.height)
        }
        const start = middleOf(rising[0].flying[0])
        expect(Math.hypot(start.x - edge.x, start.y - edge.y)).toBeLessThan(40)
        const lies = await Promise.all((await writs.all()).map(boxOf))
        for (const [at, end] of rising[rising.length - 1].flying.entries()) {
            const lands = lies.at(at - rising[rising.length - 1].flying.length)
            assertExists(lands, 'a writ lies where each lands')
            const [there, flown] = [middleOf(lands), middleOf(end)]
            expect(Math.hypot(there.x - flown.x, there.y - flown.y)).toBeLessThan(12)
        }

        const rested = (await dealSeen(table.page)).length
        await table.press(writs.first().locator('button').first())
        const frames = await dealSeen(table.page)
        const first = frames.findIndex(({ flying }) => flying.length > 0)
        const last = frames.findLastIndex(({ writs: lying }) => lying.length > 0)
        expect(first).toBeGreaterThan(0)
        expect(last).toBeGreaterThan(first)
        const lands = frames.findIndex(({ keeping }) => keeping)
        const places = frames.slice(first - 1, last + 1).map(({ surface }) => surface)
        expect([...new Set(places)]).toHaveLength(1)
        const sizes = frames.slice(0, last + 1).map(({ surface }) => surface.split(' ').slice(2))
        expect([...new Set(sizes.map(String))]).toHaveLength(1)
        expect(rested).toBeGreaterThan(lands)
        const dealt = frames.slice(first, last + 1)
        expect(dealt.filter(({ cards }) => cards.length !== 2)).toEqual([])
        expect(
            dealt.filter(({ cards, writs: lying, flying }) =>
                [...lying, ...flying].some((writ) => cards.some((card) => meets(writ, card)))
            )
        ).toEqual([])
        expect(frames.slice(lands, rested).filter(({ undo }) => undo)).toEqual([])
    },
    Drawn
)

/** Writ 1's id is no part of writ 10's. */
const holdsId = (text: string, id: string) =>
    new RegExp(`${id.replaceAll('.', String.raw`\.`)}(?!\\d)`).test(text)

interface Said {
    readonly ids: readonly string[]
    readonly names: readonly string[]
    readonly flying: readonly string[]
    readonly backs: number
}

scenario(
    'R-3.7.5, R-5.3 Contract, Hidden information: another seat sees two backs rise, and no writ’s name or face at any frame',
    'voyage-advance',
    async (table) => {
        await table.showSeat('p3')
        await table.page.evaluate(() => {
            const ids = new Set<string>()
            const names = new Set<string>()
            const flying = new Set<string>()
            const said = { ids, names, flying, backs: 0, running: true }
            Object.assign(window, { voyageSaid: said })
            const sample = () => {
                if (!said.running) {
                    return
                }
                // Cut into words first: one search for a word round the name takes most of a second
                // a frame over a stylesheet's long source map.
                for (const word of document.documentElement.outerHTML.split(/[\s"'<>]+/)) {
                    if (/mandate|charter/i.test(word)) {
                        ids.add(word)
                    }
                }
                for (const one of document.querySelectorAll('[aria-label], [title]')) {
                    names.add(one.getAttribute('aria-label') ?? '')
                    names.add(one.getAttribute('title') ?? '')
                }
                for (const one of document.querySelectorAll('title')) {
                    names.add(one.textContent ?? '')
                }
                const copies = [...document.querySelectorAll('[data-flight-face="writ"]')]
                for (const copy of copies) {
                    flying.add(copy.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '')
                }
                said.backs = Math.max(said.backs, copies.length)
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        })
        await table.another('p1', {
            type: ActionType.Move,
            asRepeat: 'repeat',
            steps: [
                {
                    piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                    to: 'space.forest.2',
                    medium: 'road'
                }
            ]
        })
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
        const dealt = await table.page.evaluate(
            () => window.feudumFixture.host.state.players[0].writsDrawn ?? []
        )
        expect(dealt).toHaveLength(2)
        await table.another('p1', { type: ActionType.KeepWrits, keep: [dealt[0]] })
        const said = await table.page.evaluate((): Said => {
            const seen = Reflect.get(window, 'voyageSaid')
            seen.running = false
            return {
                ids: [...seen.ids],
                names: [...seen.names],
                flying: [...seen.flying],
                backs: seen.backs
            }
        })
        expect(said.backs).toBe(2)
        expect(said.flying).toEqual(['Writ back'])
        for (const id of dealt) {
            expect([...said.ids, ...said.names].filter((each) => holdsId(each, id))).toEqual([])
        }
        await table.showSeat('p1')
        const own = await table.seatPanel('p1')
        const face = own.locator(`[data-writ-face="${dealt[0]}"] [aria-label]`).first()
        const name = (await face.getAttribute('aria-label')) ?? ''
        expect(name).not.toBe('')
        expect(said.names.filter((each) => each.includes(name))).toEqual([])
    },
    ['desk', 'phone', 'sideways']
)

interface NextFrame {
    readonly seat: string
    readonly lying: number
    readonly ids: readonly string[]
}

scenario(
    'R-3.7.5, R-5.1 one screen for all seats: the seat changes as a voyage’s lying writs are kept, and no frame of the next seat’s holds either',
    'voyage-advance',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        await table.boardAtRest()
        await repeatMove(table)
        const writs = table.page.locator('[data-writ-fan] [data-writ-offer]')
        await expect(writs).toHaveCount(2)
        const dealt = await table.page.evaluate(
            () => window.feudumSession.gameState.getPlayerState('p1').writsDrawn ?? []
        )
        expect(dealt).toHaveLength(2)
        const own = await table.page.locator('body').innerHTML()
        for (const id of dealt) {
            expect(holdsId(own, id), 'the seat’s own page holds each writ it is dealt').toBe(true)
        }
        // Read once every frame callback has run, right before the paint.
        await table.page.evaluate(() => {
            const seen: NextFrame[] = []
            Object.assign(window, { voyageNext: seen })
            const root = document.body
            const probe = root.appendChild(document.createElement('div'))
            probe.style.cssText = 'position: fixed; visibility: hidden; height: 1px; width: 1px'
            new ResizeObserver(() => {
                const seat = window.feudumSession.myPlayerId
                if (seat && seat !== 'p1') {
                    seen.push({
                        seat,
                        lying: root.querySelectorAll('[data-writ-fan] [data-writ-offer]').length,
                        ids: [
                            ...root.innerHTML.matchAll(/[^\s"'<>]*(?:mandate|charter)[^\s"'<>]*/gi)
                        ].map(([id]) => id)
                    })
                }
            }).observe(probe)
            const resize = () => {
                probe.style.width = probe.style.width === '1px' ? '2px' : '1px'
                requestAnimationFrame(resize)
            }
            requestAnimationFrame(resize)
        })
        await table.press(writs.first().locator('button').first())
        await expect
            .poll(() => table.page.evaluate(() => window.feudumSession.myPlayerId))
            .toBe('p2')
        await table.settled()
        await table.boardAtRest()
        const seen = await table.page.evaluate((): NextFrame[] =>
            JSON.parse(JSON.stringify(Reflect.get(window, 'voyageNext')))
        )
        expect(seen.length).toBeGreaterThan(3)
        expect(new Set(seen.map(({ seat }) => seat))).toEqual(new Set(['p2']))
        expect(seen.filter(({ lying }) => lying > 0)).toHaveLength(0)
        const held = dealt.filter((id) =>
            seen.some(({ ids }) => ids.some((each) => holdsId(each, id)))
        )
        expect(held).toEqual([])
    },
    ['desk', 'phone', 'sideways']
)
