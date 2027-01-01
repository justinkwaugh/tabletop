import { ActionType } from '@tabletop/feudum'
import { expect } from '@playwright/test'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

const EveryWidth = ['desktop', 'phone', 'sideways'] as const

/** As the code calls it: the board prints no such number. */
const SpaceNumber = /\b(?:sea|island|forest|desert|badlands|mountain) \d/i

async function openLog(table: ScenarioTable) {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    return wholeLog(table.page)
}

const entriesOf = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumSession.historyLog.entries.length)

type During = 'scroll' | 'opens' | 'replay' | 'arrive'

async function fillOf(table: ScenarioTable, during: During) {
    return table.page.evaluate(
        async ({ during, forfeit }) => {
            const frame = () => new Promise((done) => requestAnimationFrame(done))
            const tab = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
                (each) => each.textContent?.trim() === 'History'
            )
            tab?.click()
            let list: Element | null = null
            while (!list?.querySelector('[data-history-entry]')) {
                list = document.querySelector('[data-history-list]')
                await frame()
            }
            const look = (list: Element) => {
                const lines = [
                    ...list.querySelectorAll('[data-history-entry], [data-history-divider]')
                ]
                const top = list.getBoundingClientRect().top - list.scrollTop
                return {
                    names: lines.map(
                        (line) =>
                            line.getAttribute('data-first-index') ??
                            `${line.getAttribute('data-history-divider')} ${line.querySelector('[role="img"]')?.getAttribute('aria-label')}`
                    ),
                    places: lines.map((line) => Math.round(line.getBoundingClientRect().top - top)),
                    faint: lines.filter(
                        (line) => getComputedStyle(line.closest('li') ?? line).opacity !== '1'
                    ).length,
                    scrolled: list.scrollTop,
                    whole: list.querySelector('[data-history-start]') !== null,
                    replaying: window.feudumSession.historyLog.replaying
                }
            }
            const frames = [look(list)]
            let acted: Promise<unknown> | undefined
            if (during === 'scroll') {
                list.scrollTop = 300
            } else if (during === 'opens' || during === 'replay') {
                list.querySelector<HTMLElement>(`[data-history-${during}]`)?.click()
            } else if (during === 'arrive') {
                const { host, seat } = window.feudumFixture
                const card = host.state.players.find(({ playerId }) => playerId === seat)?.hand[0]
                acted = host.send(seat, { type: forfeit, kind: card })
            }
            while (!frames.at(-1)?.whole) {
                await frame()
                frames.push(look(list))
            }
            await acted
            return frames
        },
        { during, forfeit: ActionType.ForfeitCard } as const
    )
}

async function readOf(table: ScenarioTable): Promise<string> {
    return (await openLog(table)).evaluate((list) =>
        [
            list.textContent ?? '',
            ...[...list.querySelectorAll('[title]')].map((each) => each.getAttribute('title') ?? '')
        ].join('\n')
    )
}

scenario(
    'S61 R-X.1 A whole game in the log: every entry says something, and none is wider than the list',
    'log-whole-game',
    async (table) => {
        const list = await openLog(table)
        const found = await list.evaluate((element) => {
            const right = element.getBoundingClientRect().right
            const entries = [...element.querySelectorAll('[data-history-entry]')]
            const told = (entry: Element) =>
                [...entry.querySelectorAll('[data-action-line]')].map(
                    (line) => line.getAttribute('data-action-line') ?? ''
                )
            return {
                entries: entries.length,
                empty: entries.filter((entry) => told(entry).every((line) => line === '')).length,
                pictured: element.querySelectorAll('[data-action-line][role="img"] [data-part]')
                    .length,
                scrolls: element.scrollWidth - element.clientWidth,
                wide: [...element.querySelectorAll('[data-part], [data-action-line], button')]
                    .filter((each) => each.getBoundingClientRect().right > right + 0.5)
                    .map((each) => each.outerHTML.slice(0, 120))
            }
        })
        expect(found.entries).toBeGreaterThan(100)
        expect(found.empty).toBe(0)
        expect(found.pictured).toBeGreaterThan(500)
        expect(found.wide).toEqual([])
        expect(found.scrolls).toBe(0)
        expect(await readOf(table)).not.toMatch(SpaceNumber)
    },
    EveryWidth
)

scenario(
    'S57 R-3.1, R-4.4.4 Another seat’s hand is one back, and its writs are backs with their count',
    'log-draw',
    async (table) => {
        const list = await openLog(table)
        const drawn = list.locator('[data-history-entry="turn"]').first()
        await expect(drawn.locator('[data-part="writ"]')).toHaveCount(1)
        await expect(drawn.locator('[data-part="writ"]')).toHaveText(/\+2\s*$/)
        await expect(
            drawn.getByRole('img', { name: /^\w+ drew 2 writs, to keep \d$/ })
        ).toBeVisible()

        const hands = list.locator('[data-history-entry="hands"]').first()
        await expect(hands.locator('[data-part="hand"]')).toHaveCount(4)
        await expect(hands.locator('[data-part="card"]')).not.toHaveCount(0)
        await expect(hands.getByRole('img', { name: / finalised$/ })).toHaveCount(4)
        // R-3.1-H1 No pouch held a good.
        await expect(list.getByText('All finalised')).toHaveCount(0)
        await expect(
            list.getByRole('group', { name: 'All finalised', exact: true }).first()
        ).toBeVisible()
    },
    EveryWidth
)

scenario(
    'R-2.2 R-3.2 The marks between, and the start: the seats in the order the game opened in',
    'log-turn',
    async (table) => {
        const list = await openLog(table)
        await expect(list.getByRole('img', { name: 'Epoch I', exact: true })).toHaveCount(1)
        await expect(list.getByRole('img', { name: 'Round 1', exact: true })).toHaveCount(1)
        const seats = list.locator('[data-history-start] [data-part="seat"]')
        await expect(seats).toHaveCount(5)
        const apart = await seats.evaluateAll((dots) =>
            dots
                .map((dot) => dot.getBoundingClientRect())
                .map(({ left }, at, boxes) => (at > 0 ? left - boxes[at - 1].right : 6))
        )
        for (const between of apart) {
            expect(between).toBeCloseTo(6, 1)
        }
        await expect(
            list.getByRole('img', {
                name: 'The game was started. Turn order: Bram, Dov, Ana, Esme, Cleo'
            })
        ).toBeVisible()
        await expect(list.getByText(/^(?:Hand selection|turn|Dawn)$/)).toHaveCount(0)
    }
)

scenario(
    'R-X.1 A long name is cut in its chip, and the time and the buttons keep their room',
    'log-long-names',
    async (table) => {
        const list = await openLog(table)
        const heads = await list.evaluate((element) => ({
            across: element.scrollWidth - element.clientWidth,
            cut: [...element.querySelectorAll('[data-history-name] > *')].filter(
                (chip) => chip.scrollWidth > chip.clientWidth
            ).length,
            overlapping: [...element.querySelectorAll('[data-history-name]')].filter((name) => {
                const next = name.nextElementSibling
                return (
                    next !== null &&
                    name.getBoundingClientRect().right > next.getBoundingClientRect().left
                )
            }).length
        }))
        expect(heads.across).toBe(0)
        expect(heads.cut).toBeGreaterThan(0)
        expect(heads.overlapping).toBe(0)
    },
    EveryWidth
)

/** docs/hidden-information.md: this client holds every seat's hand and writs, and shows no more. */
async function markupOf(table: ScenarioTable): Promise<string> {
    const markup = await (await openLog(table)).evaluate((list) => list.outerHTML)
    // A clip path is numbered anew each time it is drawn.
    return markup.replace(/\bc\d+-/g, 'c-')
}

scenario(
    'S57 R-5.1 One screen for all seats shows a seat the log its own screen shows, with a draw open',
    'log-draw',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        const viewer = await table.page.evaluate(
            () => window.feudumSession.historyLog.viewerId ?? ''
        )
        expect(viewer).not.toBe('')
        const shared = await markupOf(table)
        await table.page.evaluate((playerId) => window.feudumFixture.show(playerId), viewer)
        expect(await markupOf(table)).toBe(shared)
    },
    ['desktop']
)

scenario(
    'S57 R-5.1 A finished game opened again shows a seat no more than before, and one screen for all seats no hand',
    'log-whole-game',
    async (table) => {
        const own = await markupOf(table)
        await table.page.evaluate(() => window.feudumFixture.reload())
        expect(await markupOf(table)).toBe(own)

        await table.page.evaluate(() => window.feudumFixture.showAll())
        const list = await openLog(table)
        expect(
            await table.page.evaluate(() => window.feudumSession.historyLog.viewerId)
        ).toBeUndefined()
        const hands = list.locator('[data-history-entry="hands"]')
        const count = await hands.count()
        expect(count).toBeGreaterThan(5)
        await expect(hands.locator('[data-part="hand"]')).toHaveCount(5 * count)
        await expect(hands.locator('[data-part="card"]')).toHaveCount(0)
    },
    ['desktop']
)

interface ReplaySample {
    readonly cardsInHands: number
    readonly seatsHands: number
    readonly rows: string
}

scenario(
    'S57 R-5-H1 One screen for all seats, a finished game: a Replay shows no more of the log than before it',
    'log-whole-game',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        const list = await openLog(table)
        const samples = await list.evaluate(async (element): Promise<ReplaySample[]> => {
            const look = (): ReplaySample => {
                const rows = [
                    ...element.querySelectorAll('[data-history-name], [data-action-line]')
                ]
                const hands = [...element.querySelectorAll('[data-history-entry="hands"]')]
                const count = (selector: string) =>
                    hands.reduce((sum, hand) => sum + hand.querySelectorAll(selector).length, 0)
                return {
                    cardsInHands: count('[data-part="card"]'),
                    seatsHands: count('[data-part="hand"]'),
                    rows: rows
                        .map((row) => row.outerHTML)
                        .join('')
                        .replace(/\bc\d+-/g, 'c-')
                }
            }
            const { historyLog, history } = window.feudumSession
            const seen = [look()]
            const replay = element.querySelector(
                '[data-history-entry="turn"] [data-history-replay]'
            )
            if (!(replay instanceof HTMLElement)) {
                throw new Error('The last turn that moved the board can be replayed')
            }
            replay.click()
            let index = -1
            while (historyLog.replaying) {
                await new Promise((done) => requestAnimationFrame(done))
                const now = history.actionIndex
                if (now !== index) {
                    index = now
                    await new Promise((done) => requestAnimationFrame(done))
                    seen.push(look())
                }
            }
            await new Promise((done) => requestAnimationFrame(done))
            return [...seen, look()]
        })
        expect(samples.length).toBeGreaterThan(3)
        for (const { cardsInHands, seatsHands, rows } of samples) {
            expect(cardsInHands).toBe(0)
            expect(seatsHands).toBe(samples[0].seatsHands)
            expect(rows === samples[0].rows).toBe(true)
        }
    },
    ['desktop']
)

scenario(
    'R-X.1 No two presses of the log overlap, the ones on the lines between rounds among them',
    'log-whole-game',
    async (table) => {
        const list = await openLog(table)
        const presses = await list.evaluate((element) => {
            const boxes = [...element.querySelectorAll('button')].map((button) =>
                button.getBoundingClientRect()
            )
            const overlapping = boxes.filter((box, at) =>
                boxes
                    .slice(at + 1, at + 4)
                    .some(
                        (next) =>
                            next.left < box.right - 0.5 &&
                            next.right > box.left + 0.5 &&
                            next.top < box.bottom - 0.5 &&
                            next.bottom > box.top + 0.5
                    )
            )
            return {
                presses: boxes.length,
                overlapping: overlapping.length,
                fingers: matchMedia('(pointer: coarse)').matches,
                small: boxes.filter(({ width, height }) => width < 44 || height < 44).length
            }
        })
        expect(presses.presses).toBeGreaterThan(100)
        expect(presses.overlapping).toBe(0)
        if (presses.fingers) {
            expect(presses.small).toBe(0)
        }
    },
    EveryWidth
)

scenario(
    'Contract, Game log and history: a long log fills below what is in sight; nothing drawn moves, fades or goes, and no line is left out',
    'log-whole-game',
    async (table) => {
        const frames = await fillOf(table, 'scroll')
        const whole = frames[frames.length - 1]
        const seen = await table.page
            .locator('[data-history-list]')
            .evaluate((list) => list.clientHeight)

        expect(frames[0].whole).toBe(false)
        expect(frames[0].places[frames[0].places.length - 1]).toBeGreaterThan(2 * seen)
        for (const { names, places, faint } of frames) {
            expect(names).toEqual(whole.names.slice(0, names.length))
            expect(places).toEqual(whole.places.slice(0, places.length))
            expect(faint).toBe(0)
        }
        expect(new Set(frames.slice(1).map(({ scrolled }) => scrolled))).toEqual(new Set([300]))
        expect(whole.names).toHaveLength(await entriesOf(table))
        // Read from the top as the game ran, backwards.
        const spans = whole.names.map(Number).filter((index) => !Number.isNaN(index))
        expect(spans).toEqual(spans.toSorted((one, other) => other - one))
    },
    EveryWidth
)

scenario(
    'Contract, Game log and history: a press on an entry while a long log fills opens it, the list stays at its top, and the older lines still join',
    'log-whole-game',
    async (table) => {
        const frames = await fillOf(table, 'opens')
        expect(frames[0].whole).toBe(false)
        const list = table.page.locator('[data-history-list]')
        await expect(list.locator('[data-history-start]')).toBeAttached()
        await expect(table.page.locator('[data-moment]')).toBeVisible()
        expect(await table.page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)
        expect(await list.evaluate((each) => each.scrollTop)).toBe(0)
        const entries = await entriesOf(table)
        await expect(list.locator('[data-history-entry], [data-history-divider]')).toHaveCount(
            entries
        )
        expect(entries).toBeGreaterThan(frames[0].names.length)
    }
)

scenario(
    'Contract, Game log and history: a Replay while a long log fills runs, and the older lines still join',
    'log-whole-game',
    async (table) => {
        const frames = await fillOf(table, 'replay')
        const whole = frames[frames.length - 1]
        expect(frames[0].whole).toBe(false)
        expect(frames.some(({ replaying }) => replaying)).toBe(true)
        for (const { names, places, faint } of frames) {
            expect(names).toEqual(whole.names.slice(0, names.length))
            expect(places).toEqual(whole.places.slice(0, places.length))
            expect(faint).toBe(0)
        }
        expect(whole.names).toHaveLength(await entriesOf(table))
        await table.page.waitForFunction(() => !window.feudumSession.historyLog.replaying)
        expect(await entriesOf(table)).toBe(whole.names.length)
    }
)

scenario(
    'Contract, Game log and history: an Action that arrives while a long log fills stands on top, and no older line is lost',
    'log-turn',
    async (table) => {
        const frames = await fillOf(table, 'arrive')
        const whole = frames[frames.length - 1]
        expect(frames[0].whole).toBe(false)
        const list = table.page.locator('[data-history-list]')
        await expect(
            list
                .locator('[data-history-entry]')
                .first()
                .getByRole('img', { name: / forfeited / })
        ).toBeVisible()
        const lines = await list.locator('[data-history-entry], [data-history-divider]').count()
        expect(lines).toBe(await entriesOf(table))
        expect(whole.names).toEqual([...new Set(whole.names)])
    }
)

interface EndedLog {
    readonly rows: { readonly dots: number; readonly laurels: number; readonly total: string }[]
    readonly name: string | null
    readonly wide: number
    readonly words: string
}

async function endOf(table: ScenarioTable): Promise<EndedLog> {
    return (await openLog(table)).evaluate((list) => {
        const entry = list.querySelector('[data-history-entry]')
        if (!entry) {
            throw new Error('The log has an entry')
        }
        const right = list.getBoundingClientRect().right
        return {
            rows: [...entry.querySelectorAll('[data-row]')].map((row) => ({
                dots: row.querySelectorAll('[data-seat-dot]').length,
                laurels: row.querySelectorAll('[data-score-leader]').length,
                total: row.querySelector('text')?.textContent ?? ''
            })),
            name: entry.getAttribute('aria-label'),
            wide: [...entry.querySelectorAll('[data-part]')].filter(
                (part) => part.getBoundingClientRect().right > right + 0.5
            ).length,
            words: list.textContent ?? ''
        }
    })
}

const laurelsOf = ({ rows }: EndedLog) => rows.reduce((sum, { laurels }) => sum + laurels, 0)

for (const [fixture, seats, laurels, tied] of [
    ['end-won', 3, 1, true],
    ['end-shared', 5, 2, true],
    ['end-in-debt', 5, 1, false]
] as const) {
    scenario(
        `S56 R-6.2, R-6.3 The end in the log, ${fixture}: a row a seat by place, its dot on every one`,
        fixture,
        async (table) => {
            const end = await endOf(table)
            const rows = end.rows.slice(0, seats)
            expect(rows.map(({ dots }) => dots)).toEqual(rows.map(() => 1))
            expect(rows.slice(0, laurels).every((row) => row.laurels === 1)).toBe(true)
            expect(laurelsOf(end)).toBe(laurels)
            expect(end.rows).toHaveLength(seats + (tied ? 1 : 0))
            const totals = await table.page.evaluate(() =>
                window.feudumSession.gameState.players
                    .map(({ score }) => score)
                    .toSorted((one, other) => other - one)
            )
            expect(rows.map(({ total }) => total.replace('−', '-'))).toEqual(totals.map(String))
            expect(end.name).toBe('The game has ended')
            expect(end.words).not.toContain('The game has ended')
            expect(end.wide).toBe(0)
        },
        EveryWidth
    )
}

for (const [fixture, laurels] of [
    ['end-called', 1],
    ['end-conceded', 0]
] as const) {
    scenario(
        `S56 A called game in the log, ${fixture}: the seats, a laurel on the winner named, no total`,
        fixture,
        async (table) => {
            const end = await endOf(table)
            expect(end.rows).toHaveLength(1)
            expect(end.rows[0]).toEqual({ dots: 4, laurels, total: '' })
            expect(end.name).toBe('The game has ended')
            expect(end.words).not.toMatch(/ended|called/)
        },
        EveryWidth
    )
}

const Ending =
    /has ended|Final scores|won by|data-score-leader|data-part="(?:laurel|seats)"|was called/

for (const [fixture, replays] of [
    ['end-won', true],
    ['end-called', false]
] as const) {
    scenario(
        `S57 R-6.3 One step before the end, ${fixture}: no total, laurel or winner in the log${replays ? ', on any frame of a Replay from there' : ''}`,
        fixture,
        async (table) => {
            const live = await (await openLog(table)).evaluate((list) => list.outerHTML)
            expect(live).toMatch(Ending)
            await table.page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await table.settled()
            const before = await (await openLog(table)).evaluate((list) => list.outerHTML)
            expect(before).not.toMatch(Ending)
            if (!replays) {
                return
            }
            const frames = await table.page.evaluate(async () => {
                const list = document.querySelector('[data-history-list]')
                const replay = list?.querySelector('[data-history-replay]')
                if (!list || !(replay instanceof HTMLElement)) {
                    throw new Error('An earlier entry can be replayed')
                }
                replay.click()
                const seen: string[] = []
                const { historyLog } = window.feudumSession
                do {
                    await new Promise((done) => requestAnimationFrame(done))
                    seen.push(list.outerHTML)
                } while (historyLog.replaying)
                return seen
            })
            expect(frames.length).toBeGreaterThan(3)
            expect(frames.filter((frame) => Ending.test(frame))).toEqual([])
        },
        ['desktop']
    )
}
