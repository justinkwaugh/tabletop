import { expect } from '@playwright/test'
import { ActionType } from '@tabletop/feudum'
import { EveryWidth, expectPressable, expectTargetSize } from './pressable.js'
import { openFixture, scenario, type ScenarioTable } from './scenarioTable.js'
import { expectUndoEndedByTheDraw, watchUndo } from './undoWatch.js'
import {
    bringWrit,
    discardTab,
    foldedWrits,
    half,
    raisedFace,
    raisedWrit,
    raiseWrit,
    writAt,
    writPress,
    writsHeld
} from './writSteps.js'

const Mandate5 = 'writ.mandate.5'
const Sword = 'writ.mandate.3'
const Charter = 'writ.charter.central-kingdom'
const Mandate6 = 'writ.mandate.6'
const HalfA = 'writ.mandate.5.alt.1'
const HalfB = 'writ.mandate.5.alt.2'
/** In ms. */
const FastMs = 200

async function userSentBy(
    table: ScenarioTable,
    press: () => Promise<void>
): Promise<{ readonly type: string; readonly [field: string]: unknown }[]> {
    const sent = () => table.page.evaluate(() => window.feudumFixture.host.actions)
    const before = (await sent()).length
    await press()
    await table.settled()
    return (await sent()).slice(before).filter(({ source }) => source === 'user')
}

const played = (actions: readonly { readonly type: string; readonly [field: string]: unknown }[]) =>
    actions.map(({ type, writId, alternative }) => ({ type, writId, alternative }))

scenario(
    'R-4.4-H1 the writs in the hand: in view, 44 px, nothing under another control, the hand clear',
    'writs-mat',
    async (table) => {
        await table.boardAtRest()
        await expectPressable(table, table.inHand())
        // R-4.4.2
        expect(await writsHeld(table)).toEqual([Mandate5, Sword, Charter])
        await expect(table.page.locator('[data-mat], [data-mat-glow]')).toHaveCount(0)
        const isFan = (await table.page.locator('[data-bottom-hand="fan"]').count()) > 0
        for (const writId of [Mandate5, Sword, Charter]) {
            await bringWrit(table, writId)
            await expect(writPress(table, writId)).toBeInViewport()
            await expectPressable(table, writPress(table, writId))
            await expectTargetSize(table, writPress(table, writId))
        }
        if (isFan) {
            await expect(table.page.locator('[data-mat-writ] [data-enlarge]')).toHaveCount(3)
        }

        await raiseWrit(table, Mandate5)
        const presses = table.page.locator('[data-mat-half], [data-under-deck]')
        await expect(presses).toHaveCount(3)
        await expectPressable(table, presses)
        await expectTargetSize(table, presses)
        // R-4.3.3 Half B wants wood the seat lacks, and a tile can bring it.
        const short = half(table, HalfB).locator('[data-cost-short]')
        await expect(short).toHaveCount(1)
        await expect(short).toHaveAttribute('data-cost-piece', 'good')
        await expect(table.lit()).toHaveCount(0)
        await expect(table.panel().locator('[data-rows="at-will"]')).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.4.4 the discard tab sends DiscardWrit, a second press nothing; R-4.4.2 a charter or a weapon gets the discard alone',
    'writs-mat',
    async (table) => {
        await raiseWrit(table, Sword)
        await expect(
            raisedWrit(table).locator('[data-mat-half], [data-mat-half-short]')
        ).toHaveCount(0)
        expect(await userSentBy(table, () => table.press(raisedFace(table)))).toEqual([])
        await expect(raisedWrit(table)).toHaveCount(0)

        await raiseWrit(table, Charter)
        await expect(
            raisedWrit(table).locator('[data-mat-half], [data-mat-half-short]')
        ).toHaveCount(0)
        const sent = await userSentBy(table, () => table.press(discardTab(table)))
        expect(played(sent)).toEqual([
            { type: ActionType.DiscardWrit, writId: Charter, alternative: undefined }
        ])
        await expect(writAt(table, Charter)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.4.2 half A sends PlayMandate with its alternative; its goods fly in, its shillings out',
    'writs-mat',
    async (table) => {
        await raiseWrit(table, Mandate5)
        let sent: Awaited<ReturnType<typeof userSentBy>> = []
        const flights = await table.flightsOf(async () => {
            sent = await userSentBy(table, () => table.press(half(table, HalfA)))
        })
        expect(played(sent)).toEqual([
            { type: ActionType.PlayMandate, writId: Mandate5, alternative: HalfA }
        ])
        expect(flights).toEqual(expect.arrayContaining(['goods: food', 'writs: Mandate 5']))
        await expect(writAt(table, Mandate5)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-4.4.2 half B, paid, sends PlayMandate with its alternative',
    'writs-mat-paid',
    async (table) => {
        await raiseWrit(table, Mandate5)
        const sent = await userSentBy(table, () => table.press(half(table, HalfB)))
        expect(played(sent)).toEqual([
            { type: ActionType.PlayMandate, writId: Mandate5, alternative: HalfB }
        ])
    },
    EveryWidth
)

scenario(
    'R-X.2 R-4.4-H4 a mandate that draws goods: Undo takes no press from the first piece in the air on',
    'writs-many-ways',
    async (table) => {
        await raiseWrit(table, Mandate6)
        await watchUndo(table.page)
        const sent = await userSentBy(table, () => table.press(half(table, 'farmer')))
        expect(sent).toMatchObject([
            { type: ActionType.PlayMandate, writId: Mandate6, rewardGuild: 'farmer' }
        ])
        await expectUndoEndedByTheDraw(table.page)
    },
    EveryWidth
)

scenario(
    'R-X.2 Undo after a discard and after mandate 5 puts the writ back in the hand at once',
    'writs-mat',
    async (table) => {
        await raiseWrit(table, Charter)
        await table.press(discardTab(table))
        await expect(writAt(table, Charter)).toHaveCount(0)
        await table.press(table.undo())
        await expect.poll(() => writsHeld(table), { timeout: FastMs }).toContain(Charter)

        await raiseWrit(table, Mandate5)
        await table.press(half(table, HalfA))
        await expect(writAt(table, Mandate5)).toHaveCount(0)
        await table.press(table.undo())
        await expect.poll(() => writsHeld(table), { timeout: FastMs }).toContain(Mandate5)
        await expect(raisedWrit(table)).toHaveCount(0)
    },
    EveryWidth
)

scenario(
    'R-X.1 another seat sees its own writs alone, and the discard; a discard flies a back',
    'writs-mat',
    async (table) => {
        await table.showSeat('p2')
        await table.boardAtRest()
        for (const writId of [Mandate5, Sword, Charter]) {
            await expect(table.page.locator(`[data-writ-face="${writId}"]`)).toHaveCount(0)
            await expect(writAt(table, writId)).toHaveCount(0)
        }
        const back = foldedWrits(table)
        if ((await back.count()) > 0) {
            await table.press(back)
        }
        expect(await writsHeld(table)).toEqual(['writ.mandate.8'])
        await raiseWrit(table, 'writ.mandate.8')
        await expect(raisedWrit(table).locator('[data-mat-half]')).toHaveCount(0)
        await expectPressable(table, discardTab(table))
        await table.press(raisedFace(table))
        await expect(raisedWrit(table)).toHaveCount(0)

        // R-4.4-H8 The holder's discard is a back to every other seat.
        const flights = await table.flightsOf(() =>
            table.another('p1', {
                type: ActionType.DiscardWrit,
                writId: Mandate5,
                outOfTurn: true,
                sequenced: true
            })
        )
        expect(flights.filter((flight) => flight.startsWith('writs:'))).toEqual([
            'writs: Writ back'
        ])
    },
    EveryWidth
)

scenario(
    'R-1.4 a stored game reopened before its card shows the writs from State, nothing raised',
    'writs-mat',
    async (table) => {
        await raiseWrit(table, Mandate5)
        await openFixture(table.page, 'writs-mat')
        await table.settled()
        await expect(raisedWrit(table)).toHaveCount(0)
        await expect(foldedWrits(table)).toHaveCount(0)
        expect(await writsHeld(table)).toEqual([Mandate5, Sword, Charter])
    },
    EveryWidth
)
