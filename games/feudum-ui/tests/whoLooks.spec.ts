import { assertExists } from '@tabletop/common'
import { ActionType, RoyalWrits } from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect } from './errorWatch.js'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

/**
 * R-3.1, R-4.4.4, docs/hidden-information.md: one screen for all seats holds every hand and writ.
 * Looking back, it writes no more than the page of the seat it was.
 */

const Names: Readonly<Record<string, string>> = Object.fromEntries(
    RoyalWrits.map(({ id }) => [id, writName(id)])
)

interface Written {
    readonly writs: readonly string[]
    readonly cards: readonly string[]
    readonly whose: readonly string[]
    readonly at: number | undefined
}

type Way = 'entry' | 'buttons' | 'replay'

function writtenLookingBack(table: ScenarioTable, way: Way, firsts: readonly number[]) {
    return table.page.evaluate(
        async ({ way, firsts, names }) => {
            const session = window.feudumSession
            const root = document.querySelector('.feudum-table')
            if (!root) {
                throw new Error('The table is drawn')
            }
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            /** Upright a press does what it does once the list has slid away. */
            const until = async (there: () => boolean) => {
                for (let frames = 0; !there(); frames += 1) {
                    if (frames > 300) {
                        throw new Error('The press did what it does')
                    }
                    await frame()
                }
            }
            const settled = async () => {
                await window.feudumFixture.settled()
                await frame()
                await frame()
            }
            const written = (): Written => {
                const html = root.innerHTML
                const of = (attribute: string) =>
                    [...root.querySelectorAll(`[${attribute}]`)].map(
                        (each) => `${attribute} ${each.getAttribute(attribute)}`
                    )
                return {
                    writs: Object.entries(names)
                        .filter(([id, name]) => html.includes(id) || html.includes(name))
                        .map(([id]) => id)
                        .sort(),
                    cards: [
                        ...root.querySelectorAll('[data-seat-card]:not([data-card-played])')
                    ].map((card) => card.getAttribute('data-seat-card') ?? ''),
                    whose: [
                        ...new Set([
                            ...of('data-mat-of'),
                            ...of('data-hand-of'),
                            ...of('data-own-plate')
                        ])
                    ].sort(),
                    at: session.isViewingHistory ? session.currentAction?.index : undefined
                }
            }
            const press = (first: number, what: 'opens' | 'replay') => {
                const button = root.querySelector<HTMLElement>(
                    `[data-first-index="${first}"] [data-history-${what}]`
                )
                if (!button) {
                    throw new Error(`The entry at ${first} ${what}`)
                }
                button.click()
                return Number(button.closest('[data-last-index]')?.getAttribute('data-last-index'))
            }
            const seen: Written[] = []
            for (const first of firsts) {
                session.history.goToEnd()
                await settled()
                if (way === 'entry') {
                    const last = press(first, 'opens')
                    await until(() => root.querySelector('[data-moment-told]') !== null)
                    await settled()
                    const { shown } = session.moments
                    seen.push({ ...written(), at: shown?.entry.jumpIndex })
                    if (session.isViewingHistory || shown?.entry.jumpIndex !== last) {
                        throw new Error(`The entry at ${first} opens over the live table`)
                    }
                    session.moments.close()
                    await settled()
                } else if (way === 'replay') {
                    press(first, 'replay')
                    await until(() => session.historyLog.replaying && session.isViewingHistory)
                    while (session.historyLog.replaying) {
                        seen.push(written())
                        await frame()
                    }
                }
            }
            if (way === 'buttons') {
                while ((session.currentAction?.index ?? 0) > firsts[0]) {
                    await session.history.goToPreviousAction()
                    await settled()
                    seen.push(written())
                }
            }
            return seen
        },
        { way, firsts, names: Names }
    )
}

const all = (seen: readonly Written[], what: 'writs' | 'cards' | 'whose') =>
    [...new Set(seen.flatMap((each) => each[what]))].sort()

for (const forfeits of [0, 1]) {
    scenario(
        `S57 R-3.1, R-4.4.4 One screen for all seats, stepped back ${forfeits} turns on: the entry, the step buttons and a replay write no other seat's writs or hand`,
        'log-turn',
        async (table) => {
            const { page } = table
            const live = await page.evaluate(
                async ({ forfeits, forfeit }) => {
                    const { host } = window.feudumFixture
                    for (let passed = 0; passed < forfeits; passed += 1) {
                        const [asked] = host.state.activePlayerIds
                        const seat = host.state.players.find(({ playerId }) => playerId === asked)
                        await host.send(asked, { type: forfeit, kind: seat?.hand?.[0] })
                    }
                    return host.state.activePlayerIds[0]
                },
                { forfeits, forfeit: ActionType.ForfeitCard } as const
            )
            await page.evaluate(() => window.feudumFixture.showAll())
            await table.settled()
            await table.press(page.getByRole('tab', { name: 'History' }))
            await wholeLog(page)
            const firsts = await page.evaluate((live) => {
                const { historyLog } = window.feudumSession
                return historyLog.entries
                    .flatMap((entry) =>
                        entry.kind === 'turn' && entry.playerId !== live && entry.replays
                            ? [entry.firstIndex]
                            : []
                    )
                    .slice(-4)
            }, live)
            expect(firsts).toHaveLength(4)

            const shared = {
                entry: await writtenLookingBack(table, 'entry', firsts),
                buttons: await writtenLookingBack(table, 'buttons', firsts),
                replay: await writtenLookingBack(table, 'replay', firsts.slice(-2))
            }
            await page.evaluate((live) => window.feudumFixture.show(live), live)
            await table.settled()
            await table.press(page.getByRole('tab', { name: 'History' }))
            await wholeLog(page)
            const own = {
                entry: await writtenLookingBack(table, 'entry', firsts),
                buttons: await writtenLookingBack(table, 'buttons', firsts),
                replay: await writtenLookingBack(table, 'replay', firsts.slice(-2))
            }

            const lasts = await page.evaluate((firsts) => {
                const { entries } = window.feudumSession.historyLog
                return firsts.map((first) =>
                    entries.flatMap((entry) =>
                        'firstIndex' in entry && entry.firstIndex === first ? [entry.lastIndex] : []
                    )
                )
            }, firsts)
            for (const { entry, buttons, replay } of [shared, own]) {
                expect(entry.map(({ at }) => at)).toEqual(lasts.flat())
                for (const way of [buttons, replay]) {
                    expect(way.length).toBeGreaterThan(10)
                    expect(way.filter(({ at }) => at === undefined)).toEqual([])
                }
            }

            expect(shared.entry).toEqual(own.entry)
            expect(shared.buttons).toEqual(own.buttons)
            for (const what of ['writs', 'cards', 'whose'] as const) {
                expect(all(shared.replay, what)).toEqual(all(own.replay, what))
            }
        }
    )
}

scenario(
    'S57 R-6.2 A finished game on one screen, stepped back and replayed: the line outside the list names no writ drawn, and no plate or mat comes up',
    'log-whole-game',
    async (table) => {
        const { page } = table
        await page.evaluate(() => window.feudumFixture.showAll())
        await table.settled()
        await table.press(page.getByRole('tab', { name: 'History' }))
        await wholeLog(page)
        const kept = await page.evaluate(
            (keep) => window.feudumSession.actions.findLast(({ type }) => type === keep)?.index,
            ActionType.KeepWrits
        )
        assertExists(kept, 'A turn kept writs')
        const seen = await page.evaluate(async (kept) => {
            const session = window.feudumSession
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            const look = () => ({
                line: document.querySelector('[data-history-description]')?.outerHTML ?? '',
                whose: document.querySelectorAll('[data-mat-of], [data-hand-of], [data-own-plate]')
                    .length
            })
            const frames = []
            await session.history.goToActionIndex(kept, { exact: true })
            await window.feudumFixture.settled()
            await frame()
            frames.push(look())
            session.history.goToEnd()
            await window.feudumFixture.settled()
            // It holds on the step before its first: the one that kept them.
            const replay = session.history.replayRange(kept + 1, kept + 2, { holdMs: 300 })
            do {
                await frame()
                frames.push(look())
            } while (session.history.replaying)
            await replay
            return frames
        }, kept)
        expect(seen[0].line).toMatch(/kept/)
        expect(seen.filter(({ line }) => /kept/.test(line)).length).toBeGreaterThan(1)
        for (const { line, whose } of seen) {
            expect(whose).toBe(0)
            for (const [id, name] of Object.entries(Names)) {
                expect(line).not.toContain(id)
                expect(line).not.toContain(name)
            }
        }
    },
    ['desktop']
)
