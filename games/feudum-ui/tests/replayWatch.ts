import { assertExists, type Point } from '@tabletop/common'
import { expect } from './errorWatch.js'
import type { ScenarioTable } from './scenarioTable.js'

interface Seen extends Readonly<Point> {
    readonly id: string
}

interface ReplayFrame {
    readonly replaying: boolean
    readonly movers: readonly Seen[]
    readonly drawn: readonly Seen[]
    readonly hiddenOutsideFlightLayer: number
    readonly tokens: number
}

declare global {
    interface Window {
        feudumReplay?: ReplayFrame[]
    }
}

/** A frame short of the landing and a box off its centre: a third of a pawn, in board units. */
const LandingSlack = 20

export async function replayLast(
    table: ScenarioTable,
    watchedPieces: string
): Promise<ReplayFrame[]> {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    // The list is newest first: the entry the spec's own Actions made.
    const replay = table.page.locator('[data-history-list] [data-history-replay]').first()
    await table.page.evaluate((selector) => {
        const frames: ReplayFrame[] = []
        window.feudumReplay = frames
        // In the board's own units, so a view the replay frames differently is no step.
        const centre = (element: Element, id: string): Seen => {
            const surface = document.querySelector('svg[data-board-surface]')
            if (!(surface instanceof SVGSVGElement)) {
                throw new Error('The table draws its board')
            }
            const board = surface.getBoundingClientRect()
            const scale = board.width / surface.viewBox.baseVal.width
            const box = element.getBoundingClientRect()
            return {
                id,
                x: (box.x + box.width / 2 - board.x) / scale,
                y: (box.y + box.height / 2 - board.y) / scale
            }
        }
        const worldOf = (piece: Element): string => {
            const world = piece.closest('[data-world]')?.getAttribute('data-world')
            if (typeof world !== 'string') {
                throw new Error('A watched piece stands in the world')
            }
            return world
        }
        const sample = () => {
            if (window.feudumReplay !== frames) {
                return
            }
            const tokens = [...document.querySelectorAll('[data-transient]')]
            const shownTokens = tokens
                .filter((token) => Number(getComputedStyle(token).opacity) > 0)
                .map((token) => centre(token, `token:${token.getAttribute('data-transient')}`))
            const copies = [...document.querySelectorAll('[data-flight]')]
                .filter(
                    (copy) =>
                        copy instanceof HTMLElement &&
                        copy.style.visibility === 'visible' &&
                        Number(copy.style.opacity || '1') > 0
                )
                .map((copy) =>
                    centre(
                        copy.querySelector('[data-flight-side]:not([hidden]) svg') ?? copy,
                        `flight:${copy.getAttribute('data-flight')}`
                    )
                )
            // A drawn piece a board motion is moving: the animator writes its pose on it.
            const sliding = [...document.querySelectorAll('[data-motion][transform]')].map(
                (piece) => centre(piece, `piece:${piece.getAttribute('data-motion')}`)
            )
            frames.push({
                replaying: window.feudumSession.isViewingHistory,
                movers: [...shownTokens, ...copies, ...sliding],
                drawn: [...document.querySelectorAll(selector)]
                    .filter((piece) => getComputedStyle(piece).visibility !== 'hidden')
                    .map((piece) => centre(piece, worldOf(piece))),
                hiddenOutsideFlightLayer: [
                    ...document.querySelectorAll('[style*="visibility: hidden"]')
                ].filter((element) => !element.closest('[data-flight-layer]')).length,
                tokens: tokens.length
            })
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    }, watchedPieces)
    await table.press(replay)
    // Upright it begins once the list has slid away.
    await table.page.waitForFunction(() => window.feudumReplay?.some((frame) => frame.replaying))
    await expect
        .poll(() => table.page.evaluate(() => window.feudumSession.isViewingHistory))
        .toBe(false)
    await table.settled()
    // Two more frames, so the last one painted is the table at rest.
    await table.page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    )
    const frames = await table.page.evaluate(() => {
        const watched = window.feudumReplay
        if (watched === undefined) {
            throw new Error('The page kept the frames it watched')
        }
        window.feudumReplay = undefined
        return watched
    })
    await table.press(table.page.getByRole('tab', { name: 'Players' }))
    return frames
}

const apart = (a: Seen, b: Seen) => Math.hypot(a.x - b.x, a.y - b.y)

export function expectReplayLands(frames: readonly ReplayFrame[]) {
    const replaying = frames.findIndex((frame) => frame.replaying)
    expect(replaying).toBeGreaterThanOrEqual(0)
    const watched = frames.slice(replaying)
    const [start] = watched
    const end = watched.at(-1)
    assertExists(end, 'The replay painted a frame')
    expect(end.replaying).toBe(false)
    const movers = [...new Set(watched.flatMap(({ movers }) => movers.map(({ id }) => id)))]
    expect(movers.length).toBeGreaterThan(0)
    const seenOf = (id: string) =>
        watched.flatMap(({ movers }) => movers.filter((mover) => mover.id === id))
    const firsts = movers.flatMap((id) => seenOf(id).slice(0, 1))
    const lasts = movers.flatMap((id) => seenOf(id).slice(-1))
    const before = new Set(start.drawn.map(({ id }) => id))
    const after = new Set(end.drawn.map(({ id }) => id))
    const arrived = end.drawn.filter(({ id }) => !before.has(id))
    const left = start.drawn.filter(({ id }) => !after.has(id))
    expect(arrived.length + left.length).toBeGreaterThan(0)
    for (const piece of arrived) {
        expect(Math.min(...lasts.map((last) => apart(last, piece)))).toBeLessThan(LandingSlack)
    }
    for (const piece of left) {
        expect(Math.min(...firsts.map((first) => apart(first, piece)))).toBeLessThan(LandingSlack)
    }
    expect(end.movers).toEqual([])
    expect(end.tokens).toBe(0)
    expect(end.hiddenOutsideFlightLayer).toBe(0)
}
