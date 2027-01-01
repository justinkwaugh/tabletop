import { assertExists, type BoundingBox } from '@tabletop/common'
import { expect } from './errorWatch.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/** In the board's own units. */
interface SailFrame {
    readonly pawn: BoundingBox
    readonly vessels: readonly { readonly box: BoundingBox; readonly over: boolean }[]
    readonly ships?: number
    readonly tag: string
    readonly plateTop: number
    readonly plays: boolean
}

declare global {
    interface Window {
        feudumSail?: SailFrame[]
    }
}

const One = 'pawn:p1:1'
const Desert1 = 'space:space.desert.1'
const Desert2 = 'space:space.desert.2'
const Desert5 = 'space:space.desert.5'
const Badlands3 = 'space:space.badlands.3'

/** In board units: the pawn's 12 and the vessel's 1. */
const UnderPawn = 13
/** In board units. */
const Near = 2
const Still = 1

async function framesOf(
    table: ScenarioTable,
    act: () => Promise<void>
): Promise<readonly SailFrame[]> {
    await table.page.evaluate((piece) => {
        const frames: SailFrame[] = []
        window.feudumSail = frames
        const look = () => {
            if (window.feudumSail !== frames) {
                return
            }
            const surface = document.querySelector('[data-board-surface]')
            const board = surface instanceof SVGSVGElement ? surface.getScreenCTM() : null
            const contents = surface?.querySelector('[data-layer="contents"]')
            const pawn = surface?.querySelector<SVGSVGElement>(
                `[data-motion="${piece}"] svg:not([data-rides] svg)`
            )
            if (!surface || !board || !contents || !pawn) {
                throw new Error('The table draws its board and the pawn')
            }
            const toBoard = board.inverse()
            // What is painted in its own frame may stand off its edge.
            const boxOf = (drawn: SVGSVGElement) => {
                const { x, y, width, height } = drawn
                const all = [x, y, width, height].map(({ baseVal }) => baseVal.value)
                const [left, top, across, down] = all
                const place = drawn.parentElement
                const shown = place instanceof SVGGraphicsElement ? place.getScreenCTM() : null
                if (!shown) {
                    throw new Error('A picture stands on the board')
                }
                const inBoard = toBoard.multiply(shown)
                const from = new DOMPoint(left, top).matrixTransform(inBoard)
                const to = new DOMPoint(left + across, top + down).matrixTransform(inBoard)
                return { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y }
            }
            const vessels = [
                ...surface.querySelectorAll<SVGSVGElement>(
                    '[data-rides] svg, [data-token="vessel"] svg, [data-world^="vessel:"] svg'
                )
            ].filter(
                (vessel) => vessel.closest('[opacity="0"]') === null && vessel.checkVisibility()
            )
            const cell = document.querySelector('[data-own-plate] [data-plate-cell="vessel:ship"]')
            const count = cell?.getAttribute('data-plate-count')
            frames.push({
                pawn: boxOf(pawn),
                vessels: vessels.map((vessel) => ({
                    box: boxOf(vessel),
                    over:
                        (contents.compareDocumentPosition(vessel) &
                            Node.DOCUMENT_POSITION_FOLLOWING) !==
                        0
                })),
                ...(count ? { ships: Number(count) } : {}),
                tag: cell?.querySelector('[data-plate-tag]')?.textContent?.trim() ?? '',
                plateTop:
                    document.querySelector('[data-own-plate]')?.getBoundingClientRect().top ?? 0,
                plays: window.feudumSession.updatingVisibleState
            })
            requestAnimationFrame(look)
        }
        look()
    }, One)
    await act()
    await table.settled()
    await expect(table.page.locator('[data-plate-tag]')).toHaveCount(0)
    return table.page.evaluate(async () => {
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
        const frames = window.feudumSail ?? []
        window.feudumSail = undefined
        return frames
    })
}

const middle = ({ x, y, width, height }: BoundingBox) => ({ x: x + width / 2, y: y + height / 2 })

function riddenIn({ pawn, vessels }: SailFrame) {
    const at = middle(pawn)
    return vessels.find(
        ({ box }) =>
            Math.abs(middle(box).x - at.x) <= Near && Math.abs(box.y - at.y - UnderPawn) <= Near
    )
}

function onItsWay(frames: readonly SailFrame[]): readonly SailFrame[] {
    const apart = (one: SailFrame, other: SailFrame) => Math.abs(one.pawn.x - other.pawn.x) > Still
    const [first] = frames
    const last = frames[frames.length - 1]
    const between = frames.filter((frame) => apart(frame, first) && apart(frame, last))
    expect(between.length, 'The pawn is seen on its way').toBeGreaterThan(5)
    return between
}

function expectRides(frames: readonly SailFrame[]): void {
    expect(frames.filter((frame) => riddenIn(frame)?.over !== true)).toEqual([])
}

const Widths = ['desk', 'phone'] as const

scenario(
    'S27 R-4.2.2 A ship placed sails under its pawn all the way, its count 0 and −1 as it leaves',
    'move-port',
    async (table) => {
        await table.playCard('Move')
        const frames = await framesOf(table, () => table.pressPick(Badlands3))
        const sailing = onItsWay(frames)
        expectRides(sailing)
        expectRides(frames.slice(frames.indexOf(sailing[0])))
        expect(sailing.every(({ vessels }) => vessels.length === 1)).toBe(true)
        expect(frames[0].ships).toBe(1)
        expect(sailing.filter(({ ships, tag }) => ships !== 0 || !/^[−-]1$/.test(tag))).toEqual([])
        const sails = frames.findIndex(({ ships }) => ships === 0)
        const after = frames.slice(sails)
        expect(after.filter(({ ships, tag }) => (ships === 0) !== (tag !== ''))).toEqual([])
        expect(after.filter(({ ships }) => ships === 1)).toEqual([])
        expect(after[after.length - 1].ships).toBeUndefined()
        const playing = after.filter(({ plays }) => plays)
        expect(playing.some(({ ships }) => ships === undefined)).toBe(true)
        expect(new Set(playing.map(({ plateTop }) => Math.round(plateTop))).size).toBe(1)

        const undone = await framesOf(table, () => table.press(table.undo()))
        expect(undone[undone.length - 1].ships).toBe(1)
        expect(undone.some(({ ships, tag }) => ships === 1 && tag === '+1')).toBe(true)
        expect(undone[undone.length - 1].vessels).toEqual([])
    },
    [...Widths, 'tablet']
)

scenario(
    'S27 R-4.2.2 A vessel boarded leaves its place as the pawn does, and the plate counts the same',
    'move-port-abandoned',
    async (table) => {
        await table.playCard('Move')
        const boards = table.page.locator('[data-way-picture="submersible"] [role="button"]')
        const frames = await framesOf(table, () => table.press(boards.first()))
        const sailing = onItsWay(frames)
        expectRides(sailing)
        expect(sailing.every(({ vessels }) => vessels.length === 1)).toBe(true)
        expect(frames.filter(({ ships, tag }) => ships !== 1 || tag !== '')).toEqual([])
    },
    [...Widths]
)

scenario(
    'S25 R-4.2.2 A staged step sails and counts nothing; the ship left behind stays, told at the send',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(One)
        const staged = await framesOf(table, () => table.pressPick(Desert2))
        const walking = onItsWay(staged)
        const boards = walking.findIndex((frame) => riddenIn(frame) !== undefined)
        expect(boards).toBeGreaterThan(5)
        expect(walking.slice(0, boards).filter(({ vessels }) => vessels.length > 0)).toEqual([])
        expectRides(walking.slice(boards))
        expect(staged.filter(({ ships, tag }) => ships !== 1 || tag !== '')).toEqual([])

        const last = await framesOf(table, () => table.pressPick(Desert5))
        const sent = onItsWay(last)
        expect(sent.filter((frame) => riddenIn(frame) !== undefined)).toEqual([])
        expect(sent.every(({ vessels }) => vessels.length === 1)).toBe(true)
        const [{ vessels }] = sent.slice(-1)
        for (const frame of sent) {
            expect(Math.abs(frame.vessels[0].box.x - vessels[0].box.x)).toBeLessThan(Still)
        }
        expect(sent.filter(({ ships, tag }) => ships !== 0 || !/^[−-]1$/.test(tag))).toEqual([])
    },
    [...Widths]
)

scenario(
    'S25 R-4.2.2 A staged step onto a ship, taken back: the ship goes with it, and the count is the same',
    'move-trail',
    async (table) => {
        const rides = table.page.locator(`[data-world="${One}"] [data-rides]`)
        await table.playCard('Move')
        await table.pressPick(One)
        await table.pressPick(Desert1)
        await table.settled()
        await expect(rides).toHaveCount(0)
        await table.pressPick(Desert2)
        await table.settled()
        await expect(rides).toHaveCount(1)
        const taken = await framesOf(table, () => table.press(table.undo()))
        assertExists(taken.at(-1), 'The Undo is seen')
        expect(taken[taken.length - 1].vessels).toEqual([])
        expect(taken.filter(({ ships }) => ships !== 1)).toEqual([])
    },
    [...Widths]
)
