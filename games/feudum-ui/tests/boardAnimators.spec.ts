import { assertExists, type Point } from '@tabletop/common'
import type { Page } from '@playwright/test'
import { expect, test } from './errorWatch.js'
import type {
    MotionFrame,
    PawnFrame,
    PaintedFrame,
    WatchedReplay
} from '../src/lib/testing/motionTablePage.js'
import { settled } from './helpers.js'

/** Board units, so a framed phone reads as the desk; the session specs prove plan and timing. */

declare global {
    interface Window {
        motionTable: {
            pressed(): Promise<string>
            walk(): Promise<MotionFrame[]>
            roundEnd(): Promise<MotionFrame[]>
            tableText(): string
            logLine(): string
            strayWrites(): string
            seat(): string
            replay(piece?: string): Promise<MotionFrame[]>
            replayPawn(): Promise<PawnFrame[]>
            replayTurn(): Promise<WatchedReplay>
        }
    }
}

const problems = new WeakMap<Page, string[]>()

test.beforeEach(({ page }) => {
    const seen: string[] = []
    problems.set(page, seen)
    page.on('pageerror', (error) => seen.push(error.message))
    page.on('console', (message) => {
        if (/Error (applying|handling)/.test(message.text())) {
            seen.push(message.text())
        }
    })
})

test.afterEach(({ page }) => {
    expect(problems.get(page)).toEqual([])
})

async function openTable(page: Page, call: string) {
    await page.goto('/')
    await page.addScriptTag({
        type: 'module',
        content: `import * as tables from '/src/lib/testing/motionTablePage.ts'
            await tables.${call}
            document.body.dataset.benchTable = ''`
    })
    await page.waitForSelector('body[data-bench-table]', { timeout: 45_000 })
    await settled(page)
    await page.evaluate(() => document.fonts.ready)
}

type Placed = MotionFrame & Point

const placed = (frames: readonly MotionFrame[]): Placed[] =>
    frames.filter((frame): frame is Placed => frame.x !== undefined && frame.y !== undefined)

function standings(frames: readonly MotionFrame[]): Placed[] {
    return placed(frames).filter(
        (frame, index, all) =>
            index === 0 || Math.hypot(frame.x - all[index - 1].x, frame.y - all[index - 1].y) > 0.25
    )
}

function expectGateAcross(frames: readonly MotionFrame[]) {
    const moving = frames.filter(({ writes }) => writes !== '')
    expect(moving.length).toBeGreaterThan(0)
    for (const frame of moving) {
        expect(frame.updating).toBe(true)
        expect(frame.capInert).toBe(true)
        expect(frame.overlaysInert).toBe(true)
        expect(frame.lit).toBe(0)
    }
    const last = frames.at(-1)
    expect(last?.updating).toBe(false)
    expect(last?.capInert).toBe(false)
    expect(last?.overlaysInert).toBe(false)
    expect(last?.writes).toBe('')
    expect(last?.tokens).toEqual([])
}

test.describe('on the desk', () => {
    test('R-3.7.1 a live Move: the pawn walks its road, the table gated, and nothing left behind', async ({
        page
    }) => {
        await openTable(page, 'openWalkTable()')
        expect(await page.evaluate(() => window.motionTable.pressed())).toContain('Move')
        const sending = page.evaluate(() => window.motionTable.walk())
        await page.waitForTimeout(250)
        await page.screenshot({ path: test.info().outputPath('walk-mid.png') })
        const frames = await sending
        await page.screenshot({ path: test.info().outputPath('walk-end.png') })

        const stood = standings(frames)
        expect(stood.length).toBeGreaterThan(5)
        const [first] = stood
        const last = stood[stood.length - 1]
        const whole = Math.hypot(last.x - first.x, last.y - first.y)
        expect(whole).toBeGreaterThan(5)
        const steps = stood
            .slice(1)
            .map((one, index) => Math.hypot(one.x - stood[index].x, one.y - stood[index].y))
        expect(Math.max(...steps)).toBeLessThan(whole / 2)
        expectGateAcross(frames)
        expect(await page.evaluate(() => window.motionTable.strayWrites())).toBe('')
    })

    test('R-4.11.1, R-4.12 the round end: die and dawn on one gated stretch, the table given back', async ({
        page
    }) => {
        await openTable(page, 'openRoundEndTable()')
        const frames = await page.evaluate(() => window.motionTable.roundEnd())
        const die = frames.filter(({ tokens }) => tokens.includes('die-face'))
        expect(die.length).toBeGreaterThan(3)
        for (const frame of die) {
            expect(frame.updating).toBe(true)
            expect(frame.capInert).toBe(true)
        }
        const last = frames.at(-1)
        expect(last?.updating).toBe(false)
        expect(last?.capInert).toBe(false)
        expect(last?.tokens).toEqual([])
        await page.screenshot({ path: test.info().outputPath('round-end.png') })
    })
})

test('S64 R-3.7.1 a replayed turn walks a pawn its first Action brought on: no jump when it shows', async ({
    page
}) => {
    await openTable(page, 'openMigrateMoveTable()')
    const frames = await page.evaluate(() => window.motionTable.replayPawn())
    const final = frames.at(-1)
    assertExists(final, 'The replay paints the pawn')
    expect(final.drawn).toBe('piece')
    const rest = frames.findIndex(
        (frame, index) =>
            index + 2 < frames.length &&
            [1, 2].every(
                (ahead) =>
                    Math.hypot(
                        frames[index + ahead].x - frame.x,
                        frames[index + ahead].y - frame.y
                    ) < 0.25
            )
    )
    expect(rest).toBeGreaterThanOrEqual(0)
    const after = frames.slice(rest)
    const landed = after[0]
    const whole = Math.hypot(final.x - landed.x, final.y - landed.y)
    expect(whole).toBeGreaterThan(5)
    const steps = after
        .slice(1)
        .map((one, index) => Math.hypot(one.x - after[index].x, one.y - after[index].y))
    expect(Math.max(...steps)).toBeLessThan(whole / 2)
})

test('S65 R-3.7.1 reduced motion: the Move lands with no tween, and what the table reads is the same', async ({
    page
}) => {
    const walk = async (reducedMotion: 'reduce' | 'no-preference') => {
        await page.emulateMedia({ reducedMotion })
        await openTable(page, 'openWalkTable()')
        expect(await page.evaluate(() => window.motionTable.pressed())).toContain('Move')
        const frames = await page.evaluate(() => window.motionTable.walk())
        return {
            frames,
            text: await page.evaluate(() => window.motionTable.tableText()),
            log: await page.evaluate(() => window.motionTable.logLine())
        }
    }
    const moving = await walk('no-preference')
    const still = await walk('reduce')

    expect(standings(moving.frames).length).toBeGreaterThan(5)
    // At most the first frame still shows it where it stood.
    const stood = standings(still.frames)
    expect(stood.length).toBeLessThanOrEqual(2)
    const from = standings(moving.frames)[0]
    const to = stood.at(-1)
    assertExists(to, 'The piece stands where the Move ends')
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(5)
    expect(placed(still.frames).at(-1)).toMatchObject({
        x: placed(moving.frames).at(-1)?.x,
        y: placed(moving.frames).at(-1)?.y
    })
    expect(still.frames.at(-1)).toMatchObject({ updating: false, writes: '', tokens: [] })
    expect(still.text).toBe(moving.text)
    expect(moving.log).toMatch(/^You moved /)
    expect(still.log).toBe(moving.log)
})

test.describe('a framed phone', () => {
    test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

    test('R-3.7.1 the walk reads the same on the board, and the view is never moved by it', async ({
        page
    }) => {
        await openTable(page, 'openWalkTable()')
        expect(await page.evaluate(() => window.motionTable.pressed())).toContain('Move')
        await settled(page)
        const frames = await page.evaluate(() => window.motionTable.walk())
        await page.screenshot({ path: test.info().outputPath('phone-walk-end.png') })
        const stood = standings(frames)
        expect(stood.length).toBeGreaterThan(5)
        const [first] = stood
        const last = stood[stood.length - 1]
        const whole = Math.hypot(last.x - first.x, last.y - first.y)
        const steps = stood
            .slice(1)
            .map((one, index) => Math.hypot(one.x - stood[index].x, one.y - stood[index].y))
        expect(Math.max(...steps)).toBeLessThan(whole / 2)
        expectGateAcross(frames)
        const moving = frames.filter(({ writes }) => writes !== '')
        expect(new Set(moving.map(({ scale }) => Math.round(scale))).size).toBe(1)
    })
})

/** Contract, Replay */
function replayedSteps({ frames, pieces }: WatchedReplay) {
    const order = [...new Set(frames.flatMap(({ seen }) => seen.map(({ id }) => id)))]
    const seenIn = (id: string) =>
        frames.flatMap(({ seen }, index) => (seen.some((one) => one.id === id) ? [index] : []))
    const placeIn = (index: number | undefined, id: string) =>
        index === undefined ? undefined : frames[index].seen.find((one) => one.id === id)
    const landing = (id: string) => {
        const first = placeIn(seenIn(id).at(0), id)
        const last = placeIn(seenIn(id).at(-1), id)
        if (!first || !last || pieces.length === 0) {
            return undefined
        }
        const travel = Math.hypot(last.x - first.x, last.y - first.y)
        const off = Math.min(...pieces.map(({ x, y }) => Math.hypot(x - last.x, y - last.y)))
        return { travel, off }
    }
    return { order, seenIn, landing }
}

/** A frame short of the landing, and a piece's box drawn off its centre: a few pixels at most. */
const LandingSlack = 6

const firstFrame = (frames: readonly PaintedFrame[], ids: readonly string[]) =>
    frames.findIndex(({ seen }) => seen.some(({ id }) => ids.includes(id)))

for (const side of [undefined, 'west'] as const) {
    test(`S64 R-3.15, R-4.6.5 a replayed turn takes on the good its first Action laid down: ${side ? 'on a desk with the West side open, the flight layer’s copy' : 'on a phone’s board, its token'} goes as the next one leaves, and the piece shows where that one ends`, async ({
        page
    }) => {
        await page.setViewportSize(
            side ? { width: 1440, height: 900 } : { width: 390, height: 844 }
        )
        await openTable(page, `openGuildRepeatTable(${side ? `'${side}'` : ''})`)
        const watched = await page.evaluate(() => window.motionTable.replayTurn())
        const { order, seenIn, landing } = replayedSteps(watched)
        expect(order).toHaveLength(2)
        const [pushed, pulled] = order
        const taken = firstFrame(watched.frames, [pulled])
        expect(seenIn(pushed)[0]).toBeLessThan(taken)
        expect(seenIn(pushed).filter((index) => index >= taken)).toEqual([])
        expect(watched.pieces).toHaveLength(1)
        const end = landing(pulled)
        expect(end?.travel).toBeGreaterThan(50)
        expect(end?.off).toBeLessThan(LandingSlack)
    })
}

test('S64 R-3.15, R-4.6.4 a replayed turn lifts the bead its first Action laid on the rosary: on a desk with the East side open, that copy goes as the lift starts, and the bead put back shows where its copy ends', async ({
    page
}) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openTable(page, `openBeadRepeatTable('east')`)
    const watched = await page.evaluate(() => window.motionTable.replayTurn())
    const { order, seenIn, landing } = replayedSteps(watched)
    expect(order).toHaveLength(3)
    const [flipped, ...lifted] = order
    const lift = firstFrame(watched.frames, lifted)
    expect(seenIn(flipped)[0]).toBeLessThan(lift)
    expect(seenIn(flipped).filter((index) => index >= lift)).toEqual([])
    for (const bead of lifted) {
        expect(seenIn(bead).length).toBeGreaterThan(5)
    }
    // The drawn bead goes to the chicken, off the open side; only the one put back lands on a piece.
    const ends = lifted.map((bead) => {
        const end = landing(bead)
        assertExists(end, 'A lifted bead is painted, and the table draws its pieces')
        return end
    })
    expect(Math.min(...ends.map(({ off }) => off))).toBeLessThan(LandingSlack)
})

test('S64 R-3.15, R-4.5.3 a replayed turn moves up the rank its first Action brought on: on a desk with the West side open, the resting copy slides with the second Migrate, and the marker shows where it stops', async ({
    page
}) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openTable(page, `openRankRepeatTable('west')`)
    const watched = await page.evaluate(() => window.motionTable.replayTurn())
    const { order, seenIn } = replayedSteps(watched)
    // The second Migrate slides the board's own piece, not a copy.
    expect(order).toHaveLength(1)
    const [marker] = order
    const places = seenIn(marker).map((index) => {
        const seen = watched.frames[index].seen.find(({ id }) => id === marker)
        assertExists(seen, 'The frame lists the marker')
        return { x: seen.x, y: seen.y }
    })
    const still = (index: number) =>
        [1, 2].every(
            (ahead) =>
                Math.hypot(
                    places[index + ahead].x - places[index].x,
                    places[index + ahead].y - places[index].y
                ) < 0.25
        )
    const rest = places.findIndex((_, index) => index + 2 < places.length && still(index))
    expect(rest).toBeGreaterThanOrEqual(0)
    const landed = places[rest]
    const last = places.at(-1)
    assertExists(last, 'The marker is painted')
    const slide = Math.hypot(last.x - landed.x, last.y - landed.y)
    expect(slide).toBeGreaterThan(5)
    expect(watched.pieces).toHaveLength(1)
    const [piece] = watched.pieces
    expect(Math.hypot(piece.x - last.x, piece.y - last.y)).toBeLessThan(LandingSlack)
})
