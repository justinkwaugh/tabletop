import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, Charters, type SpaceId, type WritId } from '@tabletop/feudum'
import { writName } from '../src/lib/model/writLabels.js'
import { expect } from './errorWatch.js'
import { enlarged, stepBack, stepForward, ZoomRow } from './locators.js'
import { edgeGlow, edgePast, mapPlace, type Edge } from './mapPlace.js'
import { meets } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

const Everywhere: readonly Width[] = [
    'desk',
    'laptop',
    'tablet',
    'phone',
    'upright',
    'sideways',
    'narrow'
]
const OneEach: readonly Width[] = ['desk', 'phone', 'sideways']
const Central = 'writ.charter.central-kingdom' as const

const endTable = (page: Page) => page.locator('[data-end-table]')
const column = (page: Page, id: string) => page.locator(`[data-end-press="${id}"]`)
const tabsOf = (page: Page) => page.locator('[data-board-surface] [data-stage-tab]')
const charters = (page: Page) => page.locator('[data-turned-charter]')
const shown = (page: Page) =>
    page.locator('[data-stage-tab], [data-end-purse], [data-turned-charter], [data-turned-veil]')

interface Tab {
    readonly seat: string
    readonly vp: number
    readonly box: BoundingBox
}

const tabsNow = (page: Page): Promise<readonly Tab[]> =>
    tabsOf(page).evaluateAll((all) =>
        all.map((tab) => {
            const plate = tab.querySelector('[data-score-plate]')
            const { x, y, width, height } = (plate ?? tab).getBoundingClientRect()
            const vp = tab.querySelector('[data-score-vp]')?.getAttribute('data-score-vp')
            return {
                seat: tab.getAttribute('data-stage-tab') ?? '',
                vp: Number(vp),
                box: { x, y, width, height }
            }
        })
    )

const boxesOf = (all: Locator) =>
    all.evaluateAll((some) =>
        some.map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect()
            return { x, y, width, height }
        })
    )

const covers = (a: BoundingBox, b: BoundingBox) =>
    a.x + 0.5 < b.x + b.width &&
    b.x + 0.5 < a.x + a.width &&
    a.y + 0.5 < b.y + b.height &&
    b.y + 0.5 < a.y + a.height
const within = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x - 1 &&
    box.y >= view.y - 1 &&
    box.x + box.width <= view.x + view.width + 1 &&
    box.y + box.height <= view.y + view.height + 1
const onEachOther = (boxes: readonly BoundingBox[]) =>
    boxes.flatMap((box, index) => boxes.slice(index + 1).filter((other) => covers(box, other)))

const viewOf = async (page: Page) => {
    const box = await page.locator('[data-board-view]').boundingBox()
    assertExists(box, 'The map is drawn')
    return box
}

async function paidIn(page: Page, id: string): Promise<Readonly<Record<string, number>>> {
    const cells = await page
        .locator('[data-end-seat]')
        .evaluateAll(
            (rows, name) =>
                rows.map((row) => [
                    row.getAttribute('data-end-seat') ?? '',
                    row.querySelector(`[data-end-${name}] [data-end-shown]`)?.textContent?.trim() ??
                        ''
                ]),
            id
        )
    return Object.fromEntries(
        cells.map(([seat, text]) => [seat, Number(text.replace('−', '-')) || 0])
    )
}

const sumsOf = (tabs: readonly Tab[]) => {
    const sums: Record<string, number> = {}
    for (const { seat, vp } of tabs) {
        sums[seat] = (sums[seat] ?? 0) + vp
    }
    return sums
}
const paidSeats = (paid: Readonly<Record<string, number>>) =>
    Object.fromEntries(Object.entries(paid).filter(([, vp]) => vp !== 0))

async function pressColumn(table: ScenarioTable, id: string): Promise<void> {
    await table.press(column(table.page, id))
    await table.boardAtRest()
}

async function pressMap(table: ScenarioTable): Promise<void> {
    const { x, y, width, height } = await viewOf(table.page)
    const at = [x + width * 0.5, y + height * 0.06] as const
    await (table.phone ? table.page.touchscreen.tap(...at) : table.page.mouse.click(...at))
}

/** In px on the page. */
interface OnMap {
    readonly tabs: readonly { readonly name: string; readonly box: BoundingBox }[]
    readonly view: BoundingBox
    readonly zoomRow: BoundingBox
    readonly glows: readonly string[]
}

const edgeOut = (box: BoundingBox, { x, y, width, height }: BoundingBox): Edge | undefined =>
    edgePast(box, { x: x + 0.5, y: y + 0.5, width: width - 1, height: height - 1 })

const badlyShown = ({ tabs, view, zoomRow, glows }: OnMap) =>
    tabs.flatMap(({ name, box }) => {
        const edge = edgeOut(box, view)
        if (edge) {
            return glows.includes(edge) ? [] : [`${name} past the ${edge}, with no glow`]
        }
        const inView =
            box.x >= view.x - 0.5 &&
            box.y >= view.y - 0.5 &&
            box.x + box.width <= view.x + view.width + 0.5 &&
            box.y + box.height <= view.y + view.height + 0.5
        return [
            ...(inView ? [] : [`${name} is cut`]),
            ...(covers(box, zoomRow) ? [`${name} is under the zoom row`] : [])
        ]
    })

interface EndBoardFrame {
    readonly now: string | undefined
    readonly told: boolean
    readonly veiled: boolean
    readonly backs: number
    readonly faces: readonly string[]
    readonly names: readonly string[]
    readonly barrels: readonly { readonly seat: string; readonly vp: string }[]
    readonly onMap: OnMap
}

declare global {
    interface Window {
        feudumEndBoard?: EndBoardFrame[]
    }
}

async function playedOut(
    table: ScenarioTable,
    named: readonly string[] = []
): Promise<readonly EndBoardFrame[]> {
    const { page } = table
    await page.evaluate(
        ([sought, zoomRow]) => {
            const frames: EndBoardFrame[] = []
            window.feudumEndBoard = frames
            const all = (selector: string) => [...document.querySelectorAll(selector)]
            const ids = ['before-dawn', 'dawn', 'voyage', 'empire', 'shillings', 'charters']
            const boxOf = (one: Element | undefined) => {
                const { x, y, width, height } = one?.getBoundingClientRect() ?? new DOMRect()
                return { x, y, width, height }
            }
            const read = () => {
                const heads = all('[data-end-table] thead th')
                const turned = all('[data-turned-charter]')
                const markup =
                    sought.length === 0 ? '' : document.documentElement.outerHTML.toLowerCase()
                frames.push({
                    now: ids.find((_, index) => heads[index]?.classList.contains('now')),
                    told: all('[data-band-winner]').length > 0,
                    veiled: all('[data-turned-veil]').length > 0,
                    backs: turned.filter((one) => !one.querySelector('[data-writ-face]')).length,
                    faces: turned.flatMap(
                        (one) =>
                            one.querySelector('[data-writ-face]')?.getAttribute('data-writ-face') ??
                            []
                    ),
                    names: sought.filter((name) => markup.includes(name)),
                    barrels: all('[data-board-surface] [data-stage-tab]')
                        .filter(() => !heads.some((head) => head.classList.contains('now')))
                        .map((one) => ({
                            seat: one.getAttribute('data-stage-tab') ?? '',
                            vp: one.querySelector('text:last-of-type')?.textContent?.trim() ?? ''
                        })),
                    onMap: {
                        tabs: all('[data-board-surface] [data-stage-tab]').map((one) => ({
                            name: `${one.getAttribute('data-stage-tab')} ${one.textContent?.trim()}`,
                            box: boxOf(one.querySelector('[data-score-plate]') ?? one)
                        })),
                        view: boxOf(all('[data-board-view]').at(0)),
                        zoomRow: boxOf(all(zoomRow).at(0)),
                        glows: all('[data-board-view] [data-edge-glow]').map(
                            (one) => one.getAttribute('data-edge-glow') ?? ''
                        )
                    }
                })
                if (window.feudumEndBoard === frames) {
                    requestAnimationFrame(read)
                }
            }
            requestAnimationFrame(read)
        },
        [named, ZoomRow] as const
    )
    const sent = page.evaluate(() => window.feudumFixture.forfeitRound())
    await expect(page.locator('[data-band-winner]').first()).toBeAttached({ timeout: 40_000 })
    await sent
    await table.settled()
    return page.evaluate(() => {
        const frames = window.feudumEndBoard ?? []
        window.feudumEndBoard = undefined
        return frames
    })
}

const nameParts = (id: WritId) =>
    [id, writName(id).split(':')[0].split(' (')[0]].map((name) => name.toLowerCase())

scenario(
    'R-6.2 a press on the empires’ column puts a tab by each location ruled and each set, which add up to it',
    'end-five',
    async (table) => {
        const { page } = table
        const before = await mapPlace(table)
        await pressColumn(table, 'empire')
        const after = await mapPlace(table)
        for (const side of ['x', 'y', 'width', 'height'] as const) {
            expect(after.view[side], side).toBeCloseTo(before.view[side], 0)
        }
        expect(after.scale).toBeCloseTo(before.scale, 4)
        const tabs = await tabsNow(page)
        expect(sumsOf(tabs)).toEqual(paidSeats(await paidIn(page, 'empire')))
        expect(onEachOther(tabs.map(({ box }) => box))).toEqual([])
    },
    Everywhere
)

scenario(
    'R-6.2 two sets of one seat have a tab each, with their three discs',
    'end-stages-sets',
    async (table) => {
        const { page } = table
        await playedOut(table)
        await pressColumn(table, 'empire')
        const threes = await tabsOf(page).evaluateAll((all) =>
            all
                .map((tab) => ({
                    seat: tab.getAttribute('data-stage-tab') ?? '',
                    discs: tab.querySelectorAll('svg').length
                }))
                .filter(({ discs }) => discs > 0)
        )
        expect(threes.filter(({ seat }) => seat === 'p1')).toHaveLength(2)
        for (const { discs } of threes) {
            expect(discs).toBe(3)
        }
        expect(onEachOther((await tabsNow(page)).map(({ box }) => box))).toEqual([])
    },
    Everywhere
)

scenario(
    'R-6.2 the viewer’s own empire comes first, a glow marks each edge with more, and every tab is reached',
    'end-five',
    async (table) => {
        const { page } = table
        await pressColumn(table, 'empire')
        const view = await viewOf(page)
        const tabs = await tabsNow(page)
        const edges = new Set(tabs.flatMap(({ box }) => edgePast(box, view) ?? []))
        const glowing = await edgeGlow(table).evaluateAll((all) =>
            all.map((one) => one.getAttribute('data-edge-glow') ?? '')
        )
        expect(new Set(glowing)).toEqual(edges)
        const own = tabs.filter(({ seat }) => seat === 'p1')
        const seen = own.filter(({ box }) => within(box, view))
        const left = Math.min(...own.map(({ box }) => box.x))
        const top = Math.min(...own.map(({ box }) => box.y))
        const across = Math.max(...own.map(({ box }) => box.x + box.width)) - left
        const down = Math.max(...own.map(({ box }) => box.y + box.height)) - top
        const fits = across <= view.width - 40 && down <= view.height - 60
        expect(seen.length).toBeGreaterThanOrEqual(fits ? own.length : Math.ceil(own.length / 2))
        for (let index = 0; index < tabs.length; index += 1) {
            const tab = tabsOf(page).nth(index)
            await table.panTo(tab)
            const [box] = await boxesOf(tab.locator('[data-score-plate]'))
            expect(within(box, await viewOf(page)), `tab ${index}`).toBe(true)
        }
        await expect(column(page, 'empire')).toHaveAttribute('aria-pressed', 'true')
    },
    Everywhere
)

function stagesRead(frames: readonly EndBoardFrame[]): readonly EndBoardFrame[] {
    const placeOf = ({ onMap }: EndBoardFrame) =>
        JSON.stringify(onMap.tabs.map(({ box }) => [Math.round(box.x), Math.round(box.y)]))
    const still = frames.filter(
        (frame, index) =>
            frame.onMap.tabs.length > 0 &&
            index >= 5 &&
            frames.slice(index - 5, index).every((one) => placeOf(one) === placeOf(frame))
    )
    return still.filter(
        ({ now }, index) => index + 1 === still.length || still[index + 1].now !== now
    )
}

for (const [seats, fixture] of [
    ['three seats', 'end-stages'],
    ['three seats with three sets', 'end-stages-sets'],
    ['five seats', 'end-stages-five']
] as const) {
    scenario(
        `R-6.2 each tab is whole in view, clear of the zoom row, or wholly past an edge that glows: ${seats}`,
        fixture,
        async (table) => {
            const { page } = table
            const read = stagesRead(await playedOut(table))
            expect(read.map(({ now }) => now)).toEqual(expect.arrayContaining(['voyage', 'empire']))
            for (const { now, onMap } of read) {
                expect.soft(badlyShown(onMap), `the stage ${now ?? 'tie'}`).toEqual([])
            }
            const columns = await page
                .locator('[data-end-press]')
                .evaluateAll((all) => all.map((one) => one.getAttribute('data-end-press') ?? ''))
            expect(columns).toEqual(expect.arrayContaining(['dawn', 'voyage', 'empire']))
            for (const id of columns) {
                await pressColumn(table, id)
                const tabs = await tabsNow(page)
                const zoomRow = await page.locator(ZoomRow).boundingBox()
                assertExists(zoomRow, 'The zoom row is drawn')
                const glows = await edgeGlow(table).evaluateAll((all) =>
                    all.map((one) => one.getAttribute('data-edge-glow') ?? '')
                )
                const onMap = {
                    tabs: tabs.map(({ seat, vp, box }) => ({ name: `${seat} ${vp}`, box })),
                    view: await viewOf(page),
                    zoomRow,
                    glows
                }
                expect.soft(badlyShown(onMap), `the column ${id}`).toEqual([])
                expect.soft(onEachOther(tabs.map(({ box }) => box)), id).toEqual([])
            }
        },
        ['sideways', 'narrow', 'phone', 'upright']
    )
}

scenario(
    'R-4.4.3 in their stage every sealed charter turns face up at once, over the dark map, all in view',
    'end-stages-charters',
    async (table) => {
        const { page } = table
        const frames = await playedOut(table)
        const turned = frames.filter(({ backs, faces }) => backs + faces.length > 0)
        expect(new Set(turned.map(({ now }) => now))).toEqual(new Set(['charters']))
        expect(new Set(turned.map(({ backs, faces }) => backs + faces.length))).toEqual(
            new Set([7])
        )
        expect(turned[0].backs).toBe(7)
        expect(new Set(turned.map(({ backs }) => backs))).toEqual(new Set([7, 0]))
        expect(turned.every(({ veiled }) => veiled)).toBe(true)
        const stage = frames.filter(({ now }) => now === 'charters')
        const dark = stage.filter(({ veiled }) => veiled)
        expect(frames.filter(({ veiled }) => veiled)).toEqual(dark)
        expect(dark.length).toBeGreaterThan(turned.length)
        expect(stage.slice(0, dark.length)).toEqual(dark)
        expect(stage.length).toBeGreaterThan(dark.length)
        const last = turned[turned.length - 1]
        const sheet = await page.evaluate(() => {
            const { gameState, actions } = window.feudumSession
            const score = actions.findLast(({ type }) => type === 'ScoreGame')
            return {
                order: gameState.players.map(({ playerId }) => playerId),
                rows: Object(Object(score).metadata).sheet
            }
        })
        const sealed: { seat: string; writId: string; vp: number }[] = sheet.rows.flatMap(
            ({ playerId, charters: own }: { playerId: string; charters: [] }) =>
                own.map((one) => ({ seat: playerId, ...Object(one) }))
        )
        expect(last.faces).toEqual(sealed.map(({ writId }) => writId))

        await pressColumn(table, 'charters')
        const view = await viewOf(page)
        const drawn = await charters(page).evaluateAll((all) =>
            all.map((one) => ({
                seat: one.getAttribute('data-turned-charter'),
                writId: one.querySelector('[data-writ-face]')?.getAttribute('data-writ-face'),
                vp: Number(one.querySelector('[data-turned-vp]')?.getAttribute('data-turned-vp'))
            }))
        )
        expect(drawn).toEqual(sealed.map(({ seat, writId, vp }) => ({ seat, writId, vp })))
        expect(drawn.some(({ vp }) => vp === 0)).toBe(true)
        await expect(page.locator('[data-turned-vp="0"]').first()).toContainText(/\b0$/)
        const boxes = await boxesOf(charters(page))
        const chips = await boxesOf(page.locator('[data-turned-vp]'))
        const zoomRow = await page.locator(ZoomRow).boundingBox()
        assertExists(zoomRow, 'The zoom row is drawn')
        for (const box of [...boxes, ...chips]) {
            expect(within(box, view)).toBe(true)
            expect(meets(box, zoomRow)).toBe(false)
        }
        for (const [index, face] of boxes.entries()) {
            const chip = chips[index]
            expect(chip.y + chip.height).toBeGreaterThanOrEqual(face.y + face.height - 1)
            expect(chip.y).toBeGreaterThan(face.y + face.height * 0.75)
            expect(Math.abs(chip.x + chip.width / 2 - face.x - face.width / 2)).toBeLessThan(1)
        }
        expect(onEachOther(boxes)).toEqual([])
        expect(new Set(boxes.map(({ width }) => Math.round(width))).size).toBe(1)
    },
    Everywhere
)

scenario(
    'R-4.4.3 with no charter sealed there is no such stage, and its column takes no press',
    'end-stages-unchartered',
    async (table) => {
        const { page } = table
        const frames = await playedOut(table)
        expect(frames.map(({ now }) => now)).not.toContain('charters')
        expect(frames.filter(({ veiled }) => veiled)).toEqual([])
        // R-6.3 One alone at the top: no barrel is counted.
        expect(frames.flatMap(({ barrels }) => barrels)).toEqual([])
        await expect(page.getByRole('columnheader', { name: /barrel/i })).toHaveCount(0)
        await expect(column(page, 'charters')).toHaveCount(0)
        await expect(column(page, 'tie')).toHaveCount(0)
        await expect(column(page, 'voyage')).toHaveCount(1)
    },
    ['desk', 'phone']
)

scenario(
    'R-4.4.3, R-4.4.4 no charter is named before it turns up, and one never sealed not at all',
    'end-stages-loss',
    async (table) => {
        const { page } = table
        const { theirs, kept } = await page.evaluate(() => {
            const { players } = window.feudumFixture.host.state
            const isCharter = (id: string) => id.startsWith('writ.charter.')
            return {
                theirs: players.slice(1).flatMap(({ writs }) => (writs ?? []).filter(isCharter)),
                kept: players[2].writs?.filter(isCharter) ?? []
            }
        })
        expect(theirs.length).toBeGreaterThan(2)
        expect(kept).toHaveLength(1)
        const frames = await playedOut(table, theirs.flatMap(nameParts))
        const before = frames.filter(({ faces }) => faces.length === 0)
        expect(new Set(before.flatMap(({ names }) => names))).toEqual(new Set())
        const sealed = new Set(frames.flatMap(({ faces }) => faces))
        const never = theirs.filter((id) => !sealed.has(id))
        expect(never).toEqual(expect.arrayContaining([...kept]))
        expect(never.length).toBeGreaterThan(1)
        const secret = never.flatMap(nameParts)
        expect(frames.flatMap(({ names }) => names).filter((one) => secret.includes(one))).toEqual(
            []
        )
        for (const viewer of ['p1', 'spectator']) {
            await table.showSeat(viewer)
            await pressColumn(table, 'charters')
            await expect(charters(page)).toHaveCount(sealed.size)
            const markup = await page.evaluate(() =>
                document.documentElement.outerHTML.toLowerCase()
            )
            expect(secret.filter((name) => markup.includes(name))).toEqual([])
        }
    },
    ['desk', 'phone']
)

scenario(
    'R-6.2 a charter turned up at the end is read by all, its ladder counting for the seat that held it',
    'end-won',
    async (table) => {
        const { page } = table
        const charter = Charters.find(({ id }) => id === Central)
        assertExists(charter?.kind === 'kingdom' ? charter : undefined, 'The centre has a charter')
        const spaces: readonly SpaceId[] = charter?.kind === 'kingdom' ? charter.spaces : []
        await page.evaluate(
            async ({ writId, all }) => {
                const { host, reload } = window.feudumFixture
                host.edit((state) => {
                    for (const [at, spaceId] of all.entries()) {
                        const playerId = at < 3 ? 'p2' : 'p1'
                        state.spaces[spaceId].ruler = { playerId, subject: false }
                    }
                })
                for (const action of host.actions) {
                    if (action.type === 'ScoreGame' && 'metadata' in action) {
                        for (const row of Object(action.metadata).sheet) {
                            row.charters = row.playerId === 'p2' ? [{ writId, vp: 7 }] : []
                        }
                    }
                }
                await reload()
            },
            { writId: Central, all: [...spaces] }
        )
        const holder = await page.evaluate(() => window.feudumSession.getPlayerName('p2'))
        const ladder = page.locator('[data-table-layer="enlarged"] [data-read-ladder]')
        for (const viewer of ['p1', 'p3', 'spectator']) {
            await table.showSeat(viewer)
            await pressColumn(table, 'charters')
            await expect(charters(page)).toHaveCount(1)
            await expect(charters(page).locator('[data-turned-vp]')).toHaveText(/\+7$/)
            await table.press(charters(page).locator('[data-enlarge]'))
            await table.grown(enlarged(page))
            await expect(ladder.locator('[data-ruled]')).toHaveText('3')
            await expect(page.locator('[data-board-surface] [data-space-ring]')).toHaveCount(
                spaces.length
            )
            await expect(enlarged(page)).toHaveAccessibleDescription(
                new RegExp(`${holder} rules 3 of them`)
            )
            await expect(page.locator('[data-turned-veil]')).toBeHidden()
            await page.keyboard.press('Escape')
            await expect(enlarged(page)).toHaveCount(0)
            await table.boardAtRest()
            await expect(charters(page)).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(shown(page)).toHaveCount(0)
        }
    },
    OneEach
)

scenario(
    'R-4.4.3, R-6.2 a press on a column while a charter is read puts that back alone, and the map with it',
    'end-won',
    async (table) => {
        const { page } = table
        await page.evaluate(async (writId) => {
            const { host, reload } = window.feudumFixture
            for (const action of host.actions) {
                if (action.type === 'ScoreGame') {
                    for (const row of Object(Object(action).metadata).sheet) {
                        row.charters = row.playerId === 'p2' ? [{ writId, vp: 7 }] : []
                    }
                }
            }
            await reload()
        }, Central)
        await pressColumn(table, 'charters')
        const before = await mapPlace(table)
        const isBack = async () => {
            await expect(enlarged(page)).toHaveCount(0)
            await expect(column(page, 'charters')).toHaveAttribute('aria-pressed', 'true')
            await expect(column(page, 'empire')).toHaveAttribute('aria-pressed', 'false')
            const after = await mapPlace(table)
            expect(after.table.x).toBeCloseTo(before.table.x, 0)
            expect(after.table.y).toBeCloseTo(before.table.y, 0)
        }
        const read = async () => {
            await table.press(charters(page).locator('[data-enlarge]'))
            await table.grown(enlarged(page))
        }
        await read()
        const head = await column(page, 'empire').boundingBox()
        assertExists(head, 'The column is drawn')
        const [x, y] = [head.x + head.width / 2, head.y + head.height / 2]
        await (table.phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
        await isBack()
        await read()
        await column(page, 'empire').focus()
        await page.keyboard.press('Enter')
        await isBack()
        await pressColumn(table, 'empire')
        await expect(column(page, 'empire')).toHaveAttribute('aria-pressed', 'true')
    },
    OneEach
)

for (const [name, fixture, barrels] of [
    ['the first fuller', 'end-stages', [2, 1]],
    ['both level', 'end-stages-level', [2, 2]],
    ['three seats, two level again', 'end-stages-three', [2, 1, 2]]
] as const) {
    scenario(
        `R-6.3 level at the top the barrels are told before the winner: ${name}`,
        fixture,
        async (table) => {
            const { page } = table
            const frames = await playedOut(table)
            const told = frames.filter((frame) => frame.barrels.length > 0)
            expect(told.length).toBeGreaterThan(5)
            expect(told.filter(({ told: winner }) => winner)).toEqual([])
            await pressColumn(table, 'tie')
            await expect(tabsOf(page).locator('text:last-of-type')).toHaveText(barrels.map(String))
            const view = await viewOf(page)
            const tabs = await boxesOf(tabsOf(page).locator('[data-score-plate]'))
            for (const box of tabs) {
                expect(within(box, view)).toBe(true)
            }
            expect(onEachOther(tabs)).toEqual([])
            const middles = tabs.map(({ y, height }) => y + height / 2)
            if (barrels.length > 2) {
                expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(1)
            }
            const most = Math.max(...barrels)
            const strokes = await tabsOf(page)
                .locator('[data-score-plate]')
                .evaluateAll((all) => all.map((one) => one.getAttribute('stroke')))
            const bright = strokes[barrels.findIndex((barrel) => barrel === most)]
            expect(strokes.map((stroke) => stroke === bright)).toEqual(
                barrels.map((barrel) => barrel === most)
            )
        },
        Everywhere
    )
}

scenario(
    'R-6.2 each column shows what it paid and goes with a second press, and moves no number and no table',
    'end-five',
    async (table) => {
        const { page } = table
        const sent = await page.evaluate(() => window.feudumFixture.host.actions.length)
        const texts = await endTable(page).textContent()
        const panels = await page.locator('[data-seat-score]').allTextContents()
        const place = await endTable(page).boundingBox()
        const before = await mapPlace(table)
        const stands = async (id: string) => {
            await expect(column(page, id)).toHaveAttribute('aria-pressed', 'true')
            await expect(
                endTable(page).locator('[data-end-press][aria-pressed="true"]')
            ).toHaveCount(1)
            const now = await mapPlace(table)
            expect(now.scale).toBeCloseTo(before.scale, 4)
            for (const side of ['x', 'y', 'width', 'height'] as const) {
                expect(now.view[side]).toBeCloseTo(before.view[side], 0)
            }
            expect(await endTable(page).boundingBox()).toEqual(place)
            expect(await endTable(page).textContent()).toBe(texts)
            const drawn = [
                ...(await boxesOf(page.locator('[data-board-surface] [data-score-plate]'))),
                ...(await boxesOf(page.locator('[data-end-purse]'))),
                ...(await boxesOf(charters(page)))
            ]
            expect(drawn.length, id).toBeGreaterThan(0)
            expect(onEachOther(drawn), id).toEqual([])
            expect(
                drawn.some((box) => within(box, now.view)),
                id
            ).toBe(true)
        }
        await expect(column(page, 'before-dawn')).toHaveCount(0)
        const ids = ['dawn', 'voyage', 'empire', 'shillings', 'charters', 'tie'] as const
        for (const id of ids) {
            await pressColumn(table, id)
            await stands(id)
            if (id === 'dawn' || id === 'voyage' || id === 'empire') {
                expect(sumsOf(await tabsNow(page)), id).toEqual(paidSeats(await paidIn(page, id)))
            }
            await pressColumn(table, id)
            await expect(shown(page)).toHaveCount(0)
            await expect(column(page, id)).toHaveAttribute('aria-pressed', 'false')
        }
        for (const id of ids) {
            await pressColumn(table, id)
            await stands(id)
        }
        expect(await page.locator('[data-seat-score]').allTextContents()).toEqual(panels)
        expect(await page.evaluate(() => window.feudumFixture.host.actions.length)).toBe(sent)
    },
    Everywhere
)

scenario(
    'R-6.2 in full screen, where the table lies over the map, a column takes another’s place too',
    'end-won',
    async (table) => {
        const { page } = table
        await table.press(page.getByRole('button', { name: 'Enter full screen' }))
        await expect(page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
        for (const id of ['dawn', 'empire', 'charters', 'tie'] as const) {
            await pressColumn(table, id)
            await expect(column(page, id)).toHaveAttribute('aria-pressed', 'true')
            await expect(
                endTable(page).locator('[data-end-press][aria-pressed="true"]')
            ).toHaveCount(1)
            await expect(shown(page)).not.toHaveCount(0)
        }
        await pressColumn(table, 'tie')
        await expect(shown(page)).toHaveCount(0)
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario(
    'R-6.2 a column takes its press anywhere down its length, and by keyboard; a seat’s name takes none',
    'end-won',
    async (table) => {
        const { page } = table
        const tap = (x: number, y: number) =>
            table.phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
        const cells = page.locator('[data-end-voyage]')
        for (const cell of [cells.first(), cells.last()]) {
            const box = await cell.boundingBox()
            assertExists(box, 'The cell is drawn')
            await tap(box.x + box.width / 2, box.y + box.height / 2)
            await expect(column(page, 'voyage')).toHaveAttribute('aria-pressed', 'true')
            await tap(box.x + 2, box.y + box.height - 3)
            await expect(column(page, 'voyage')).toHaveAttribute('aria-pressed', 'false')
        }
        const name = await page.locator('[data-end-row="Ana"] .name').boundingBox()
        assertExists(name, 'The name is drawn')
        await tap(name.x + name.width / 2, name.y + name.height / 2)
        await expect(shown(page)).toHaveCount(0)
        await expect(page.locator('[data-table-layer]')).toHaveCount(0)
        if (!table.phone) {
            await column(page, 'dawn').focus()
            await page.keyboard.press('Tab')
            await page.keyboard.press('Enter')
            await expect(column(page, 'voyage')).toHaveAttribute('aria-pressed', 'true')
            await page.keyboard.press('Tab')
            await page.keyboard.press('Space')
            await expect(column(page, 'empire')).toHaveAttribute('aria-pressed', 'true')
        }
    },
    OneEach
)

scenario(
    'R-6.2 the tabs stay while the map is slid or zoomed; Escape or a press on the map puts them away, and the board takes presses',
    'end-won',
    async (table) => {
        const { page } = table
        await pressColumn(table, 'empire')
        const count = await tabsOf(page).count()
        await (table.phone ? table.touchPan(-60, 0) : table.dragView(-60, 0))
        await expect(tabsOf(page)).toHaveCount(count)
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await table.boardAtRest()
        await page.waitForTimeout(400)
        await expect(tabsOf(page)).toHaveCount(count)
        const tabs = await tabsNow(page)
        expect(onEachOther(tabs.map(({ box }) => box))).toEqual([])
        const { height } = tabs[0].box
        expect(height).toBeGreaterThan(table.phone ? 18 : 24)
        expect(height).toBeLessThan(table.phone ? 24 : 36)
        await page.keyboard.press('Escape')
        await expect(shown(page)).toHaveCount(0)
        await pressColumn(table, 'voyage')
        await pressMap(table)
        await expect(shown(page)).toHaveCount(0)
        await expect(column(page, 'voyage')).toHaveAttribute('aria-pressed', 'false')
        await expect(page.locator('[data-table-layer], [data-guild-read]')).toHaveCount(0)
        await expect(page.locator('.takes-press')).toHaveCount(0)
        await table.press(page.locator('[data-guild-board="monk"]'))
        await expect(page.locator('[data-guild-read]')).toHaveCount(1)
    },
    OneEach
)

scenario(
    'S61 R-6.2 one step back from the end shows no charter, no tab and no total, and the column is not kept',
    'end-won',
    async (table) => {
        const { page } = table
        const named = await page.evaluate(() =>
            window.feudumFixture.host.state.players
                .slice(1)
                .flatMap(({ sealedCharters }) => sealedCharters ?? [])
        )
        expect(named.length).toBeGreaterThan(0)
        for (const [on, show] of [
            ['its own page', () => window.feudumFixture.show('p1')],
            ['a shared screen', () => window.feudumFixture.showAll()]
        ] as const) {
            await page.evaluate(show)
            await table.settled()
            await pressColumn(table, 'charters')
            await expect(charters(page).first()).toBeVisible()
            await table.press(stepBack(page))
            await expect(page.locator('[data-table-header]')).toContainText('History')
            await expect(shown(page)).toHaveCount(0)
            await expect(endTable(page)).toHaveCount(0)
            const markup = await page.evaluate(() =>
                document.documentElement.outerHTML.toLowerCase()
            )
            expect(
                named.flatMap((id) => nameParts(id)).filter((name) => markup.includes(name)),
                on
            ).toEqual([])
            await table.press(stepForward(page))
            await expect(endTable(page)).toBeVisible()
            await expect(shown(page)).toHaveCount(0)
            await expect(page.locator('[data-end-press][aria-pressed="true"]')).toHaveCount(0)
        }
    },
    ['desk', 'phone']
)

scenario(
    'S56 R-6.2 a Replay of the scoring has the same stages, and goes back to where a pressed column left the map',
    'end-stages',
    async (table) => {
        const { page } = table
        await playedOut(table)
        await pressColumn(table, 'empire')
        const left = await mapPlace(table)
        await page.evaluate(async (type) => {
            const { historyLog, actions } = window.feudumSession
            const at = actions.findLastIndex((action) => action.type === type)
            const entry = historyLog.entries.find(
                (one) => 'firstIndex' in one && one.firstIndex <= at && one.lastIndex >= at
            )
            if (entry && 'firstIndex' in entry) {
                await historyLog.replay(entry, { holdMs: 50 })
            }
        }, ActionType.ScoreGame)
        await expect(page.locator('[data-band-winner]').first()).toBeAttached({ timeout: 30_000 })
        await page.waitForTimeout(900)
        await expect(shown(page)).toHaveCount(0)
        const after = await mapPlace(table)
        expect(after.table.x).toBeCloseTo(left.table.x, 0)
        expect(after.table.y).toBeCloseTo(left.table.y, 0)
        expect(after.scale).toBeCloseTo(left.scale, 4)
        await pressColumn(table, 'empire')
        const tabs = await tabsNow(page)
        expect(sumsOf(tabs)).toEqual(paidSeats(await paidIn(page, 'empire')))
        await expect(column(page, 'empire')).toHaveAttribute('aria-pressed', 'true')
    },
    OneEach
)

scenario(
    'S51 a record with a gap shows what it has: no last dawn, no charters, and an empire the board disagrees with by its sums',
    'end-won',
    async (table) => {
        const { page } = table
        await page.evaluate(async () => {
            const { host, reload } = window.feudumFixture
            for (const action of host.actions) {
                if (action.type === 'BeginDawn') {
                    Object(action).metadata = undefined
                }
                if (action.type === 'ScoreGame') {
                    const { sheet } = Object(Object(action).metadata)
                    for (const row of sheet) {
                        row.charters = []
                    }
                    sheet[0].largeEmpire.sets += 1
                    sheet[0].largeEmpire.vp += 3
                }
            }
            await reload()
        })
        await expect(column(page, 'dawn')).toHaveCount(0)
        await expect(column(page, 'charters')).toHaveCount(0)
        await pressColumn(table, 'empire')
        await expect(tabsOf(page)).toHaveCount(0)
        const paid = paidSeats(await paidIn(page, 'empire'))
        const chips = page.locator('[data-end-purse]')
        await expect(chips).toHaveText(
            Object.values(paid).map((vp) => new RegExp(`^\\s*\\+${vp}$`))
        )
        await pressColumn(table, 'voyage')
        await expect(chips).toHaveCount(0)
        await expect(tabsOf(page)).not.toHaveCount(0)
    },
    ['desk', 'phone']
)
