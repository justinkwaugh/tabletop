import type { Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType, Goods } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { EveryWidth, expectPressable, meets } from './pressable.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

interface Frame {
    readonly at: number
    /** In the board's units. */
    readonly moved: Readonly<Record<string, readonly [number, number]>>
    readonly copies: Readonly<Record<string, readonly [number, number]>>
    readonly rings: number
    readonly trail: number
    readonly twice: readonly string[]
    readonly hidden: number
}

declare global {
    interface Window {
        feudumUndoFrames?: Frame[]
    }
}

/** In ms. */
const UndoMs = 200
/** In ms. */
const RunMs = 180
/** In ms, so a run that outstays its time is seen to. */
const WatchMs = 400

const Pawn = 'pawn:p1:1'
const RoadEnd = 'space:space.desert.1'
const Badlands3 = 'space:space.badlands.3'
const Forest3 = 'space:space.forest.3'

const preview = (table: ScenarioTable) => table.page.locator('[data-undo-preview]')
const tag = (table: ScenarioTable, cell: string) =>
    table.page.locator(`[data-plate-cell="${cell}"] [data-plate-tag]`)
const trail = (table: ScenarioTable) => table.page.locator('[data-board-surface] [data-trail]')

function tableOf(table: ScenarioTable) {
    return table.page.evaluate(() => {
        const each = (selector: string, ...names: readonly string[]) =>
            [...document.querySelectorAll(selector)]
                .map((one) => names.map((name) => one.getAttribute(name)).join(' '))
                .toSorted()
        return {
            state: window.feudumSession.gameState.dehydrate(),
            pieces: each('[data-board-surface] [data-world]', 'data-world', 'transform'),
            lit: each('[data-board-surface] [data-pick-role="lit"]', 'data-pick', 'data-reach'),
            hand: each('[data-bottom-hand] [data-hand-card]', 'data-hand-card'),
            counts: each('[data-plate-cell]', 'data-plate-cell', 'data-plate-count'),
            stores: ['data-purse', 'data-coffer', 'data-barn'].map((name) =>
                each(`[data-board-surface] [${name}]`, name)
            )
        }
    })
}

async function undone(table: ScenarioTable): Promise<readonly Frame[]> {
    await table.page.evaluate(() => {
        const frames: Frame[] = []
        window.feudumUndoFrames = frames
        const sample = () => {
            if (window.feudumUndoFrames !== frames) {
                return
            }
            const worlds = [...document.querySelectorAll('[data-board-surface] [data-world]')].map(
                (one) => one.getAttribute('data-world') ?? ''
            )
            frames.push({
                at: performance.now(),
                moved: Object.fromEntries(
                    [...document.querySelectorAll('[data-board-surface] [data-motion]')].flatMap(
                        (one) => {
                            const [x, y] = [
                                ...(one.getAttribute('transform') ?? '').matchAll(/-?[\d.]+/g)
                            ].map(([part]) => Number(part))
                            return y === undefined
                                ? []
                                : [[one.getAttribute('data-motion') ?? '', [x, y] as const]]
                        }
                    )
                ),
                copies: Object.fromEntries(
                    [...document.querySelectorAll<HTMLElement>('[data-flight]')]
                        .filter(({ style }) => style.visibility === 'visible')
                        .map((one) => {
                            const { x, y, width, height } = one.getBoundingClientRect()
                            return [
                                one.dataset.flight ?? '',
                                [x + width / 2, y + height / 2] as const
                            ]
                        })
                ),
                rings: document.querySelectorAll(
                    '[data-board-surface] [data-pick^="pawn:"] [data-pick-core]'
                ).length,
                trail: document.querySelectorAll('[data-board-surface] [data-trail]').length,
                twice: worlds.filter((world, index) => worlds.indexOf(world) !== index),
                hidden: [...document.querySelectorAll('[style*="visibility: hidden"]')].filter(
                    (one) => !one.closest('[data-flight-layer]')
                ).length
            })
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    })
    await table.press(table.undo())
    await table.page.waitForTimeout(WatchMs)
    await table.settled()
    return table.page.evaluate(() => {
        const frames = window.feudumUndoFrames ?? []
        window.feudumUndoFrames = undefined
        return frames
    })
}

const moves = ({ moved, copies }: Frame) =>
    Object.keys(moved).length > 0 || Object.keys(copies).length > 0

const lastSeen = (frames: readonly Frame[]) =>
    Object.values(Object.fromEntries(frames.flatMap(({ copies }) => Object.entries(copies))))
const firstSeen = (frames: readonly Frame[]) => lastSeen(frames.toReversed())

const distance = ([x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]) =>
    Math.hypot(x2 - x1, y2 - y1)

/**
 * The last frame in motion may be the one the run ends in, so the one before it has the limit: the
 * slack is a frame at each end of the run, as long as this machine made it.
 */
function expectQuick(frames: readonly Frame[]): void {
    const moving = frames.filter(moves)
    expect(moving.length).toBeGreaterThan(1)
    expect(moving[moving.length - 2].at - moving[0].at).toBeLessThanOrEqual(UndoMs)
    const still = frames.at(-1)
    assertExists(still, 'The table was watched')
    expect(still).toMatchObject({ moved: {}, copies: {}, hidden: 0 })
    expect(frames.flatMap(({ twice }) => twice)).toEqual([])
}

const sentCount = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.actions.length)

async function expectTakesBack(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<readonly Frame[]> {
    await table.boardAtRest()
    const before = await tableOf(table)
    await press()
    await table.settled()
    expect(await tableOf(table)).not.toEqual(before)
    const frames = await undone(table)
    await table.boardAtRest()
    expect(await tableOf(table)).toEqual(before)
    return frames
}

const isPhone = ({ page }: ScenarioTable) => {
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
    return Math.min(width, height) < 500
}

scenario(
    'Contract, Spacing: Undo at the turn band’s right end, grey and a hand’s size, the plate centred at its widest',
    'writs-mat',
    async (table) => {
        const { page } = table
        await page.evaluate((goods) => {
            const { host, seat } = window.feudumFixture
            host.edit((state) => {
                const player = state.getPlayerState(seat)
                for (const good of goods) {
                    player.goods[good] = 12
                }
                player.shillings = 24
                Object.assign(player.vessels, { ship: 1, submersible: 1, 'flying-machine': 1 })
            })
        }, Goods)
        await page.evaluate(() => window.feudumFixture.host.reconcile(window.feudumFixture.seat))
        await table.settled()
        const band = page.locator('[data-table-header]')
        const plate = page.locator('[data-own-plate]')
        const without = { band: await boxOf(band), plate: await boxOf(plate) }
        await expect(table.undo()).toHaveCount(0)
        await table.playCard('Guild')
        const undo = table.undo()
        await expect(undo).toHaveText('Undo')
        await expectPressable(table, undo)

        const box = await boxOf(undo)
        const around = await boxOf(band)
        expect(box.height).toBeCloseTo(isPhone(table) ? 44 : 38, 0)
        expect(box.width).toBeGreaterThanOrEqual(isPhone(table) ? 71.5 : 60)
        expect(around.x + around.width - (box.x + box.width)).toBeLessThanOrEqual(17)
        expect(box.y).toBeGreaterThanOrEqual(around.y)
        expect(box.y + box.height).toBeLessThanOrEqual(around.y + around.height + 0.5)
        expect({ band: around, plate: await boxOf(plate) }).toEqual(without)
        for (const other of [plate, page.locator('[data-table-header] > .title')]) {
            expect(meets(box, await boxOf(other))).toBe(false)
        }

        const style = await undo.evaluate((button) => {
            const { fontSize, borderRadius, borderWidth, borderColor, backgroundColor, color } =
                getComputedStyle(button)
            return { fontSize, borderRadius, borderWidth, borderColor, backgroundColor, color }
        })
        expect(style).toMatchObject({
            fontSize: isPhone(table) ? '16px' : '17px',
            borderRadius: '12px',
            borderWidth: '2px',
            borderColor: 'rgb(120, 113, 108)',
            color: 'rgb(245, 245, 244)'
        })
    },
    EveryWidth
)

scenario(
    'R-3.7.1 Undo of a step: the piece runs back along its road, then the roads light again',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Pawn)
        const frames = await expectTakesBack(table, () => table.pressPick(RoadEnd))
        expectQuick(frames)
        const run = frames.filter(({ moved }) => moved[Pawn])
        expect(run.length).toBeGreaterThan(1)
        expect(run.every(({ trail: shown, rings }) => shown > 0 && rings === 0)).toBe(true)
        expect(frames.at(-1)).toMatchObject({ trail: 0, rings: 1 })
        // No stride is longer than its top speed, twice its mean, covers in the time this machine
        // left for it.
        const places = [[0, 0] as const, ...run.map(({ moved }) => moved[Pawn])]
        const strides = places.slice(1).map((place, index) => distance(places[index], place))
        const road = strides.reduce((sum, stride) => sum + stride, 0)
        const first = frames.indexOf(run[0])
        for (const [index, stride] of strides.entries()) {
            // A frame is noted a little after it is drawn, so the one before has its time as well.
            const passed = run[index].at - frames[Math.max(0, first + index - 2)].at
            expect(stride).toBeLessThan((2 * road * passed) / RunMs)
        }
    },
    EveryWidth
)

scenario('R-3.7.1 two steps: each Undo takes back one press', 'move-trail', async (table) => {
    const sent = await sentCount(table)
    await table.playCard('Move')
    await table.pressPick(Pawn)
    await expectTakesBack(table, async () => {
        await table.pressPick(RoadEnd)
        await table.settled()
        expectQuick(await expectTakesBack(table, () => table.pressPick(Badlands3)))
        await expect(trail(table)).toHaveCount(1)
    })
    expect(await sentCount(table)).toBe(sent)
})

scenario(
    'R-3.7.1 a far press’s steps all go back with one Undo',
    'move-reach-three',
    async (table) => {
        // R-3.7.1
        await table.playCard('Move')
        expectQuick(await expectTakesBack(table, () => table.pressPick(Forest3)))
        await expect(trail(table)).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-3.7.1 reduced motion: a step taken back stands at once, with nothing run',
    'move-trail',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.playCard('Move')
        await table.pressPick(Pawn)
        const frames = await expectTakesBack(table, () => table.pressPick(RoadEnd))
        expect(frames.filter(moves)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'R-3.16 a pick not yet sent: the card goes back to the hand, the hand and pouch as they were',
    'undo-two-cards',
    async (table) => {
        await table.boardAtRest()
        const before = await tableOf(table)
        await table.playCard('Guild')
        await expect(table.playedSlot()).toBeVisible()
        await undone(table)
        await table.boardAtRest()
        expect(await tableOf(table)).toEqual(before)
    },
    ['desk', 'phone']
)

/** R-3.12.2 */
async function taxed(table: ScenarioTable): Promise<void> {
    await table.playCard('Tax')
    await table.press(table.page.locator('[data-board-surface] [data-decline] [role="button"]'))
}

scenario(
    'R-3.12 Undo of a sent Tax: the coins go back where they came from',
    'cards-tax-knight',
    async (table) => {
        await table.boardAtRest()
        const before = await tableOf(table)
        await taxed(table)
        await table.settled()
        await expect(tag(table, 'shillings')).toHaveText('+4')
        await table.boardAtRest()
        // R-3.12.1 With the scroll gone a coin's place is the space its line names.
        const places = await table.page.evaluate(() => {
            const { seat } = window.feudumFixture
            const { gameState } = window.feudumSession
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            const layer = document.querySelector('[data-flight-layer]')?.getBoundingClientRect()
            return gameState.ruledSpaceIds(seat).flatMap((id) => {
                const box = document
                    .querySelector(`[data-board-surface] [data-pick="space:${id}"]`)
                    ?.getBoundingClientRect()
                if (!box || !view || !layer) {
                    return []
                }
                const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
                const seen = x > view.left && x < view.right && y > view.top && y < view.bottom
                // A place past the view's edge is no end: with its card gone too, the table's
                // middle is.
                return [
                    seen
                        ? ([x, y] as const)
                        : ([layer.x + layer.width / 2, layer.y + layer.height / 2] as const)
                ]
            })
        })
        const frames = await undone(table)
        expectQuick(frames)
        const [starts, ends] = [firstSeen(frames), lastSeen(frames)]
        expect(ends.length).toBe(4)
        for (const [index, end] of ends.entries()) {
            const left = Math.min(...places.map((place) => distance(place, end)))
            expect(left).toBeLessThan(distance(starts[index], end) / 4)
        }
        expect(await tableOf(table)).toEqual(before)
        await expect(tag(table, 'shillings')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-3.12 the tag on Undo: −4 as the coins leave, with reduced motion too',
    'cards-tax-knight',
    async (table) => {
        for (const reducedMotion of ['no-preference', 'reduce'] as const) {
            await table.page.emulateMedia({ reducedMotion })
            await taxed(table)
            await table.settled()
            await table.press(table.undo())
            await expect(tag(table, 'shillings')).toHaveText('−4')
            await expect(tag(table, 'shillings')).toHaveCount(0)
        }
    },
    ['desk', 'phone']
)

scenario(
    'R-3.8 Undo of an Influence puts its marker and its shilling back',
    'cards-merchant-under-marker',
    async (table) => {
        await table.boardAtRest()
        const before = await tableOf(table)
        await table.playCard('Influence')
        const [space] = Object.keys(await table.litChips())
        await table.pressPick(space)
        await table.settled()
        expect(await tableOf(table)).not.toEqual(before)
        expectQuick(await undone(table))
        await table.boardAtRest()
        expect(await tableOf(table)).toEqual(before)
    },
    ['desk', 'phone']
)

scenario(
    'R-4.6.3 Undo of a guild’s trade gives back the goods and the shillings',
    'guild-merchant-trade-members',
    async (table) => {
        await table.boardAtRest()
        const before = await tableOf(table)
        await table.playCard('Guild')
        await table.pressPick('guild:merchant')
        await table.grown(table.grownGuild())
        for (const good of ['Iron', 'Iron', 'Wood']) {
            await table.press(
                table
                    .grownGuild()
                    .locator(`[data-trade-role="lit"][aria-label^="${good},"]`)
                    .first()
            )
        }
        await table.settled()
        const { state } = await tableOf(table)
        expect(state.guilds.merchant).not.toEqual(before.state.guilds.merchant)
        expectQuick(await undone(table))
        await table.boardAtRest()
        expect(await tableOf(table)).toEqual(before)
    },
    ['desk', 'phone']
)

scenario(
    'Contract, Spacing: pointing at Undo shows the step it takes back, and sends nothing',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Pawn)
        await table.pressPick(RoadEnd)
        await table.boardAtRest()
        const before = await tableOf(table)
        const sent = await sentCount(table)
        const undo = table.undo()
        const ringOf = () => undo.evaluate((button) => getComputedStyle(button).outlineStyle)
        expect(await ringOf()).toBe('none')

        await undo.hover()
        await expect(preview(table)).toHaveCount(1)
        expect(await ringOf()).toBe('solid')
        await expect(preview(table).locator('[data-undo-road]')).toHaveCount(1)
        const shown = preview(table).locator(`[data-undo-piece="${Pawn}"]`)
        await expect(shown).toHaveCount(1)
        expect(await onItsGhost(table, shown)).toBe(true)

        await table.page.mouse.move(1, 1)
        await expect(preview(table)).toHaveCount(0)
        expect(await ringOf()).toBe('none')

        await focusByKeyboard(table, undo)
        await expect(preview(table)).toHaveCount(1)
        await table.page.keyboard.press('Tab')
        await expect(preview(table)).toHaveCount(0)
        expect(await tableOf(table)).toEqual(before)
        expect(await sentCount(table)).toBe(sent)
    },
    ['desk', 'laptop']
)

/** As the keyboard does, so it wears the keyboard's focus. */
async function focusByKeyboard({ page }: ScenarioTable, target: Locator): Promise<void> {
    await target.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(target).toBeFocused()
}

async function onItsGhost(table: ScenarioTable, shown: Locator): Promise<boolean> {
    const ring = await boxOf(shown.locator('circle').last())
    const ghost = await boxOf(table.page.locator(`[data-staged-ghost="${Pawn}"]`))
    const middle = (box: typeof ring) => [box.x + box.width / 2, box.y + box.height / 2]
    const [a, b] = [middle(ring), middle(ghost)]
    return Math.hypot(a[0] - b[0], a[1] - b[1]) < 2
}

scenario(
    'Contract, Spacing: pointing at Undo after a sent Move shows every road and where the piece set out; a card alone shows the outline',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await table.undo().hover()
        await expect(table.undo()).toHaveCSS('outline-style', 'solid')
        await expect(preview(table)).toHaveCount(0)
        await table.page.mouse.move(1, 1)
        await table.pressPick(Forest3)
        await table.settled()
        await expect(table.undo()).toBeVisible()
        const sent = await sentCount(table)
        await table.undo().hover()
        await expect(preview(table).locator('[data-undo-road]')).toHaveCount(2)
        await expect(preview(table).locator(`[data-undo-piece="${Pawn}"]`)).toHaveCount(1)
        expect(await sentCount(table)).toBe(sent)
        await table.press(table.undo())
        await table.settled()
        await expect(preview(table)).toHaveCount(0)
    },
    ['desk']
)

scenario(
    'Contract, Phone layout: a tap on Undo shows no preview',
    'move-trail',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Pawn)
        await table.pressPick(RoadEnd)
        await table.boardAtRest()
        await table.page.evaluate(() => {
            const seen = new MutationObserver(() => {
                if (document.querySelector('[data-undo-preview]')) {
                    document.documentElement.setAttribute('data-preview-seen', '')
                }
            })
            seen.observe(document.body, { childList: true, subtree: true })
        })
        await table.press(table.undo())
        await table.settled()
        await expect(table.page.locator('html')).not.toHaveAttribute('data-preview-seen', '')
    },
    ['tablet', 'phone']
)

scenario(
    'Standard 15a Undo stands once the turn has passed, until the next seat presses',
    'cards-defend',
    async (table) => {
        await table.playCard('Defend')
        await table.settled()
        expect(await table.activeSeats()).not.toContain('p1')
        await expect(table.undo()).toBeVisible()
        const [next] = await table.activeSeats()
        const [kind] = await table.page.evaluate(
            (seat) =>
                window.feudumFixture.host.state.players.find(({ playerId }) => playerId === seat)
                    ?.hand ?? [],
            next
        )
        await table.another(next, { type: ActionType.ForfeitCard, kind })
        await expect(table.undo()).toHaveCount(0)
    },
    ['desk', 'phone']
)

scenario(
    'R-X.2 Undo stands while another seat is asked, and goes with its answer',
    'conquer-asks',
    async (table) => {
        await table.playCard('Conquer')
        await table.pressPick('pawn:p1:1')
        const sword = table.page.locator('[data-fight-send] [role="button"]')
        await table.boardAtRest(sword)
        await table.panTo(sword)
        await table.press(sword)
        await expect(table.headerWaiting()).toHaveText('Waiting on Ana')
        await expect(table.undo()).toBeVisible()
        await table.another('p1', {
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
        await expect(table.undo()).toHaveCount(0)
    },
    ['desk', 'phone']
)

/** R-X.2 What a press turned over for all to see can't be taken back. */
const Turned = [
    ['a writ drawn', 'cards-explore', { type: ActionType.Explore, revealsInfo: true }],
    [
        'goods drawn from the haversack',
        'cards-harvest-beads',
        {
            type: ActionType.Harvest,
            revealsInfo: true,
            spaceId: 'space.desert.3',
            mode: 'plain'
        }
    ],
    [
        'a seal turned',
        'guild-monk-pull',
        {
            type: ActionType.GuildAction,
            revealsInfo: true,
            guildId: 'monk',
            fn: 'pull',
            params: { scrollSpaces: ['guild.noble.scroll.r1c1'] }
        }
    ]
] as const

for (const [what, fixture, action] of Turned) {
    scenario(
        `R-X.2 Undo is gone after ${what}`,
        fixture,
        async (table) => {
            const sent = await sentCount(table)
            const seat = await table.page.evaluate(() => window.feudumFixture.seat)
            await table.another(seat, action)
            expect(await sentCount(table)).toBeGreaterThan(sent)
            await expect(table.undo()).toHaveCount(0)
        },
        ['desk']
    )
}
