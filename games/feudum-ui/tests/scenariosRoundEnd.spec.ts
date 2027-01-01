import { expect } from '@playwright/test'
import { ActionType, MachineState } from '@tabletop/feudum'
import { collectionsSent, pressChip } from './collecting.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import {
    foldBack,
    foldedWrits,
    raisedFace,
    raiseWrit,
    tabbedWrits,
    tabOf,
    writPress,
    writsHeld
} from './writSteps.js'

const atWill = (table: ScenarioTable) => table.panel().locator('[data-rows="at-will"]')
const HalfA = '[data-mat-half="writ.mandate.5.alt.1"]'

scenario('S50 R-4.4.2 At will, from the hand', 'writs-at-will', async (table) => {
    await expect(atWill(table)).toHaveCount(0)
    expect(await writsHeld(table)).toEqual(['writ.mandate.5'])
    await table.playCard('Tax')
    if (table.phone) {
        await table.press(foldedWrits(table))
    }
    await expect(writPress(table, 'writ.mandate.5')).toBeEnabled()
    if (table.phone) {
        await table.press(foldBack(table))
        await expect(foldedWrits(table)).toHaveCount(1)
    }
    await table.press(table.undo())
    await raiseWrit(table, 'writ.mandate.5')
    await expect(table.page.locator(HalfA)).toHaveAccessibleName(/A: 1 food → 3s$/)
    const flights = await table.flightsOf(() => table.press(table.page.locator(HalfA)))
    expect(flights).toEqual(expect.arrayContaining(['goods: food', 'writs: Mandate 5']))
    await expect(table.page.locator('[data-mat-writ="writ.mandate.5"]')).toHaveCount(0)
})

scenario('S51 R-4.4.3 No charter is sealed during play', 'writs-charter-held', async (table) => {
    await raiseWrit(table, 'writ.charter.central-kingdom')
    await expect(table.page.locator('[data-raised-writ] [data-mat-half]')).toHaveCount(0)
    await expect(table.page.locator('[data-under-deck]')).toHaveCount(1)
    await expect(table.row('Seal · 1 seal')).toHaveCount(0)
    await table.press(raisedFace(table))
    const own = await table.seatPanel('p1')
    const face = own.locator('[data-writ-face="writ.charter.central-kingdom"]')
    await expect(face).toBeVisible()
    await expect(face).not.toHaveAttribute('data-writ-sealed', '')
    await table.closeSeatPanel()
})

/** R-4.4.4 */
async function overTheLimit(table: ScenarioTable) {
    await table.playCard('Explore')
    // The cross on the card sends the keep without Shovels & Swords.
    await table.press(table.page.locator('[data-writ-fan] button[aria-label="Mandate 6"]'))
    await table.press(table.page.locator('[data-played-decline]'))
    await expect(table.page.locator('[data-spoken-line]')).toHaveText('Discard 1')
    await expect(tabbedWrits(table).locator('[data-discard-tab]')).toHaveCount(4)
}

scenario('S52 R-4.4.4 Writ limit: a discard', 'writs-limit', async (table) => {
    await overTheLimit(table)
    const flights = await table.flightsOf(() => table.press(tabOf(table, 'writ.mandate.5')))
    // R-4.4-H8
    expect(flights.filter((flight) => flight.startsWith('writs:'))).toEqual(['writs: Mandate 5'])
    expect(await table.activeSeats()).not.toContain('p1')
})

scenario('S52 R-4.4.4 Writ limit: a mandate from the mat', 'writs-limit', async (table) => {
    await overTheLimit(table)
    await raiseWrit(table, 'writ.mandate.5')
    await table.press(table.page.locator(HalfA))
    await expect(table.page.locator('[data-mat-writ="writ.mandate.5"]')).toHaveCount(0)
    expect(await table.activeSeats()).not.toContain('p1')
})

/** R-4.10.1 */
const feedOf = (table: ScenarioTable, pawn: number, feed: string) =>
    table.page.locator(`[data-feed-pawn="${pawn}"] [data-feed="${feed}"]`)

const hungryOf = (table: ScenarioTable) =>
    table.page
        .locator('[data-pick^="pawn:"][data-pick-role="lit"]')
        .evaluateAll((pawns) =>
            pawns.map((pawn) => Number(pawn.getAttribute('data-pick')?.split(':')[2]))
        )

async function feed(table: ScenarioTable, pawn: number, way: string) {
    const button = feedOf(table, pawn, way)
    if ((await button.count()) === 0) {
        await table.panTo(table.page.locator(`[data-pick="pawn:p1:${pawn}"]`))
    }
    await table.press(button)
}

async function mealsOf(table: ScenarioTable, press: () => Promise<void>) {
    await expect(table.page.locator('[data-flight-row="goods"]')).toHaveCount(0)
    const flights = await table.flightsOf(press)
    return { flights, meals: flights.filter((flight) => flight.startsWith('goods: ')) }
}

const stepOf = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumFixture.host.state.machineState)

scenario('S53 R-4.10.1 Nourish choice', 'nourish-choice', async (table) => {
    await expect(table.page.locator('[data-table-header]')).toContainText('Your turn')
    await expect(table.panel().locator('[data-order-row], [data-primary]')).toHaveCount(0)
    const [first, second, third] = (await hungryOf(table)).toSorted((a, b) => a - b)
    await feed(table, first, 'food')
    // R-4.10.1
    await expect(feedOf(table, first, 'food')).toHaveCount(0)
    expect(await hungryOf(table)).toHaveLength(2)
    const wine = await mealsOf(table, () => feed(table, second, 'wine'))
    expect(wine.meals).toEqual(['goods: sulfur'])
    const { flights, meals } = await mealsOf(table, () => feed(table, third, 'unfed'))
    expect(meals).toEqual([])
    expect(flights).toEqual(
        expect.arrayContaining([expect.stringMatching(/^pawns: Ana's \w+ pawn$/)])
    )
    expect(await stepOf(table)).not.toBe(MachineState.Nourishing)
    await expect(table.page.locator('[data-feed-stand]')).toHaveCount(0)
})

scenario(
    'S53 R-4.10.1 Nourish, food for every pawn: each still takes its press',
    'nourish-fed',
    async (table) => {
        const pawns = await hungryOf(table)
        expect(pawns).toHaveLength(3)
        for (const [index, pawn] of pawns.entries()) {
            expect(await stepOf(table)).toBe(MachineState.Nourishing)
            const { meals } = await mealsOf(table, () => feed(table, pawn, 'food'))
            expect(meals, `press ${index + 1}`).toEqual(['goods: food'])
        }
        expect(await stepOf(table)).not.toBe(MachineState.Nourishing)
    }
)

async function dieFacesOf(table: ScenarioTable, press: () => Promise<void>): Promise<string[]> {
    await table.page.evaluate(() => {
        const faces: string[] = []
        Object.assign(window, { feudumDieFaces: faces })
        const sample = () => {
            const face =
                document
                    .querySelector('[data-token="die"][opacity="1"] [data-die-number]')
                    ?.getAttribute('data-die-number') ?? ''
            if (face && faces.at(-1) !== face) {
                faces.push(face)
            }
            if (Reflect.get(window, 'feudumDieFaces') === faces) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    await press()
    return table.page.evaluate(() => {
        const faces = Reflect.get(window, 'feudumDieFaces')
        Object.assign(window, { feudumDieFaces: undefined })
        return Array.isArray(faces) ? faces.map(String) : []
    })
}

scenario('S54 R-4.11.2, R-4.12 Progress roll and dawn', 'dawn-roll', async (table) => {
    const forfeit = { type: ActionType.ForfeitCard, kind: 'migrate' }
    let flights: string[] = []
    const faces = await dieFacesOf(table, async () => {
        flights = await table.flightsOf(() => table.another('p3', forfeit))
    })
    // R-4.11.1 Desert's stack is the fourth from the left.
    expect(faces.at(-1)).toBe('4')
    expect(flights).toEqual(
        expect.arrayContaining([
            'board: progress-die',
            'token: die',
            'token: tile',
            'board: stack:desert',
            'board: epoch-marker',
            'token: glow',
            'token: score'
        ])
    )
    // R-4.11
    await expect(table.panel()).not.toContainText('removed')
    await expect(table.panel()).not.toContainText('Epoch II dawn')
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    await expect(
        table.page
            .locator('[data-history-list]')
            .getByRole('img', { name: /Desert I removed.*Epoch II dawned/ })
    ).toHaveCount(1)
})

async function goodsOf(table: ScenarioTable, of: string): Promise<number> {
    const panel = await table.seatPanel(of)
    const held = await panel.locator('[data-supply-good]').allTextContents()
    await table.closeSeatPanel()
    return held.reduce((sum, text) => sum + Number(text.replace(/\D/g, '')), 0)
}

scenario('S55 R-4.12.3 Collect landscapes', 'dawn-collect', async (table) => {
    expect(Object.keys(await table.litChips()).sort()).toEqual([
        'space:space.island.3',
        'space:space.sea.2'
    ])
    const [ana, bram] = [await goodsOf(table, 'p1'), await goodsOf(table, 'p2')]
    // The island's orchard brings food.
    const flights = await table.flightsOf(() => pressChip(table, 'space.island.3', 'take'))
    expect(flights.filter((flight) => flight === 'goods: food')).toHaveLength(6)
    expect(await goodsOf(table, 'p1')).toBe(ana + 5)
    expect(await goodsOf(table, 'p2')).toBe(bram + 1)
    expect(await collectionsSent(table.page)).toEqual([])
    await pressChip(table, 'space.sea.2', 'leave')
    expect(await collectionsSent(table.page)).toEqual([
        expect.objectContaining({ spaceIds: ['space.island.3'] })
    ])
    expect(await goodsOf(table, 'p1')).toBe(ana + 5)
    expect(await goodsOf(table, 'p2')).toBe(bram + 1)
})

scenario('S56 R-6.1, R-6.3 End of game', 'game-end', async (table) => {
    const end = table.page.locator('[data-end-table]')
    const winner = end.locator('[data-end-row="Ana"]')
    await expect(winner.locator('[data-score-leader]')).toBeVisible()
    await expect(table.page.locator('[data-table-header] [data-band-winner="Ana"]')).toBeVisible()
    await expect(end.getByRole('columnheader').last()).toHaveAccessibleName(
        'Tie broken by barrel sulfur'
    )
    await expect(end.locator('[data-end-barrel] [data-end-shown]')).toHaveText(['2', '1'])
    await expect(end.locator('[data-end-row]')).toHaveCount(3)
    for (const column of [
        'before-dawn',
        'dawn',
        'voyage',
        'empire',
        'shillings',
        'charters',
        'total'
    ]) {
        await expect(end.locator(`[data-end-${column}]`).first()).toBeVisible()
    }
    await expect(winner.locator('[data-end-charters] [data-end-shown]')).toHaveText('+5')
    await expect(table.primary()).toHaveCount(0)
    const own = await table.seatPanel('p1')
    await expect(
        own.locator('[data-writ-face="writ.charter.sulfur-barrel"][data-writ-sealed]')
    ).toBeVisible()
    await table.closeSeatPanel()
    await table.showSeat('spectator')
    await table.press(end.locator('[data-end-press="charters"]'))
    const charter = table.page.locator('[data-turned-charter]')
    await expect(charter).toHaveCount(1)
    await expect(charter.locator('[data-writ-face="writ.charter.sulfur-barrel"]')).toBeVisible()
    await expect(charter.locator('[data-writ-back]')).toHaveCount(0)
    await expect(charter.locator('[data-turned-vp]')).toHaveText(/\+5/)
})
