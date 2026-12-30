import { expect, type Locator } from '@playwright/test'
import type { Point } from '@tabletop/common'
import { ZoomRow } from './locators.js'
import { expectPressable } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'
import { faultsOf, groundOf } from './tailedTabs.js'

const Phones = ['phone', 'upright', 'sideways', 'narrow'] as const satisfies readonly Width[]

const Desert2 = 'space.desert.2'
const Desert3 = 'space.desert.3'

interface OverTheFoot {
    readonly over: readonly string[]
    readonly under: readonly string[]
    readonly taken: readonly string[]
    readonly foot?: Point
}

const overTheFoot = (drawn: Locator): Promise<OverTheFoot> =>
    drawn.evaluate((part, zoomRow) => {
        const Across = 24
        const Down = 12
        const surface = part.closest('[data-board-surface]')
        const holder = part.closest('[data-chip], [data-decline]')
        const view = part.closest('[data-board-view]')?.getBoundingClientRect()
        if (!surface || !holder || !view) {
            throw new Error('a chip or a red cross is drawn on the board, in its view')
        }
        const controls = [...surface.ownerDocument.querySelectorAll(zoomRow)].map((row) =>
            row.getBoundingClientRect()
        )
        const lying = [
            ...[...surface.querySelectorAll('[data-stack]')].map((stack) => ({
                name: stack.getAttribute('data-stack') ?? '',
                stack
            })),
            ...[...surface.querySelectorAll('[data-die]')].map((die) => ({
                name: 'die',
                stack: die
            }))
        ].map(({ name, stack }) => ({ name, stack, box: stack.getBoundingClientRect() }))
        const { left, top, width, height } = part.getBoundingClientRect()
        const round = part instanceof SVGCircleElement
        const isIn = ({ x, y }: { x: number; y: number }, box: DOMRect) =>
            x > box.left && x < box.right && y > box.top && y < box.bottom
        const points = Array.from({ length: (Across + 1) * (Down + 1) }, (_, index) => ({
            across: (index % (Across + 1)) / Across,
            down: Math.floor(index / (Across + 1)) / Down
        }))
            .filter(({ across, down }) => !round || Math.hypot(across - 0.5, down - 0.5) < 0.48)
            .map(({ across, down }) => ({
                x: left + 1 + across * (width - 2),
                y: top + 1 + down * (height - 2)
            }))
            .filter((point) => isIn(point, view) && !controls.some((row) => isIn(point, row)))
        const met = lying.filter(({ box }) => points.some((point) => isIn(point, box)))
        const taken = points.flatMap(({ x, y }) => {
            const hit = surface.ownerDocument.elementFromPoint(x, y)
            return hit && holder.contains(hit)
                ? []
                : [hit?.closest('[aria-label]')?.getAttribute('aria-label') ?? 'nothing']
        })
        const foot = points.findLast((point) => met.some(({ box }) => isIn(point, box)))
        return {
            over: met.map(({ name }) => name),
            under: met
                .filter(
                    ({ stack }) =>
                        holder.compareDocumentPosition(stack) & Node.DOCUMENT_POSITION_FOLLOWING
                )
                .map(({ name }) => name),
            taken: [...new Set(taken)],
            ...(foot ? { foot } : {})
        }
    }, ZoomRow)

const chipOf = (table: ScenarioTable, target: string) =>
    table.chip(target).locator(':scope > rect').first()
const crossOf = (table: ScenarioTable, spaceId: string) =>
    table.page.locator(`[data-marker-preview="${spaceId}"] [data-decline] circle`).first()

async function expectOverTheFoot(table: ScenarioTable, part: Locator): Promise<void> {
    await table.panTo(part)
    await table.boardAtRest(part)
    const { over, under, taken } = await overTheFoot(part)
    expect(over.length, 'it reaches over the stacks or the die').toBeGreaterThan(0)
    expect({ under, taken }, 'what is drawn over it, or pressed in its place').toEqual({
        under: [],
        taken: []
    })
}

async function pressOverTheFoot(table: ScenarioTable, part: Locator): Promise<void> {
    const { foot } = await overTheFoot(part)
    if (!foot) {
        throw new Error('it reaches over the stacks or the die')
    }
    await (table.phone
        ? table.page.touchscreen.tap(foot.x, foot.y)
        : table.page.mouse.click(foot.x, foot.y))
    await table.settled()
}

scenario(
    "R-3.8 an Influence's red cross at the map's foot stands over the stacks, and a press there leaves its space out",
    'cards-influence-low',
    async (table) => {
        await table.playCard('Influence')
        const cross = crossOf(table, Desert3)
        await expectOverTheFoot(table, cross)
        await pressOverTheFoot(table, cross)
        await expect(table.page.locator('[data-marker-preview]')).toHaveCount(2)
        await expect(table.page.locator(`[data-marker-preview="${Desert3}"]`)).toHaveCount(0)
        await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
    },
    // A desk's cross here barely reaches the stacks: the one by the die is tried there.
    ['tablet', ...Phones]
)

scenario(
    "R-3.8 an Influence's red cross by the die stands over it",
    'cards-influence-low',
    async (table) => {
        await table.playCard('Influence')
        await expectOverTheFoot(table, crossOf(table, Desert2))
    },
    ['desk', 'tablet']
)

scenario(
    "R-3.13.2 a Starve's tab at the map's foot stands over the stacks, and a press there picks its serf",
    'starve-low',
    async (table) => {
        await table.playCard('Conquer')
        const serf = `marker:${Desert2}:p2:serf`
        const tab = chipOf(table, serf)
        await expectOverTheFoot(table, tab)
        await pressOverTheFoot(table, tab)
        await expect(table.pick(serf)).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
    },
    ['desk', 'tablet', ...Phones]
)

scenario(
    "R-3.13 a Conquer's tab at the map's foot stands over the stacks, and a press there picks its target",
    'conquer-low',
    async (table) => {
        await table.playCard('Conquer')
        const knight = 'pawn:p1:1'
        const tab = chipOf(table, knight)
        await expectOverTheFoot(table, tab)
        await pressOverTheFoot(table, tab)
        await expect(table.pick(knight)).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
    },
    ['phone']
)

scenario(
    "R-3.9.1 an Improve's tab at the map's foot stands over the stacks, and a press there picks its space",
    'cards-improve-low',
    async (table) => {
        await table.playCard('Improve')
        const tab = chipOf(table, `space:${Desert3}`)
        await expectOverTheFoot(table, tab)
        await pressOverTheFoot(table, tab)
        await expect(table.pick(`space:${Desert3}`)).toHaveAttribute('data-pick-role', 'picked')
        await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
    },
    Phones
)

for (const spaceId of [Desert3, Desert2]) {
    scenario(
        `R-4.6.3 the Farmer's trade: ${spaceId}'s tab at the map's foot stands off the stacks and the die, and its press picks its farm`,
        'guild-farmer-trade-low',
        async (table) => {
            const farm = `space:${spaceId}`
            await table.playCard('Guild')
            await table.pressPick('guild:farmer')
            await table.boardAtRest()
            await table.panTo(table.pick(farm).locator(':scope > rect').first())
            const press = table.page.locator(`[data-chip-of="${farm}"] [data-chip-press]`)
            await table.boardAtRest(press)
            expect(faultsOf(await groundOf(table.page))).toEqual([])
            await expectPressable(table, press)
            await table.press(press)
            await expect(table.page.locator('[data-table-layer]')).toHaveCount(0)
            await table.press(table.popup().locator('[data-picture="reward"]').first())
            await table.settled()
            const sent = await table.page.evaluate(() =>
                window.feudumFixture.host.actions.findLast(({ source }) => source === 'user')
            )
            expect(sent).toMatchObject({
                guildId: 'farmer',
                fn: 'trade',
                params: { farmSpaceId: spaceId }
            })
        },
        ['tablet', ...Phones]
    )
}
