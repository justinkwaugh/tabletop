import { assertExists } from '@tabletop/common'
import type { Monument } from '@tabletop/great-zimbabwe'
import { describe, expect, it } from 'vitest'
import { sharedClayFixture } from './ritualFixture.js'
import { craftsmanPart, planRitual, type RitualPart } from './ritualPlan.js'
import { GoodsAim, ritualTradeOff } from './ritualTradeOff.js'

// `alsoOpenWithoutPresses` stands for monuments elsewhere that the presses' goods hold back.
function tradeOff(
    aim: GoodsAim,
    presses: readonly RitualPart[] = [],
    alsoOpenWithoutPresses: readonly Monument[] = []
) {
    const { rite, offers, raises } = sharedClayFixture()
    const cheapest = planRitual(rite, offers, presses).offers
    const keepingOpen = planRitual(rite, offers, presses, raises.keepingOpen).offers
    const byDefault = raises.keepingOpen(offers, [])
    assertExists(cheapest, 'The cheapest goods are found')
    assertExists(keepingOpen, 'The goods that keep monuments open are found')
    assertExists(byDefault, 'The default goods are found')
    return ritualTradeOff({
        ritual: rite,
        raises,
        aim,
        cheapest,
        keepingOpen,
        leftOpenWithoutPresses: [...raises.leftOpen(byDefault), ...alsoOpenWithoutPresses]
    })
}

const cells = (found: ReturnType<typeof tradeOff>) => found?.monuments.map((each) => each.cell)

describe('what the goods in hand do to the other monuments', () => {
    it('says which monument the goods keep open, and what the cheapest would cost', () => {
        const found = tradeOff(GoodsAim.KeepOpen)
        expect(found).toMatchObject({ kind: 'keeps', extra: 2, cheapestCost: 1 })
        expect(cells(found)).toEqual(['0,2'])
    })

    it('warns that the cheapest goods hold a monument back, and offers to keep it open', () => {
        const found = tradeOff(GoodsAim.Cheapest)
        expect(found).toMatchObject({ kind: 'blocks', byCattle: false, keepOpenCost: 3 })
        expect(cells(found)).toEqual(['0,2'])
    })

    it('warns when goods the player pressed for hold a monument back, with nothing to switch to', () => {
        const found = tradeOff(GoodsAim.KeepOpen, [craftsmanPart('potter:1')])
        expect(found).toMatchObject({ kind: 'blocks', byCattle: false })
        expect(found).not.toHaveProperty('keepOpenCost')
        expect(cells(found)).toEqual(['0,2'])
    })

    it('warns of a monument the presses hold back, though the goods still keep another open', () => {
        const elsewhere = { cell: '9,9', playerId: 'p', level: 3 }
        const found = tradeOff(GoodsAim.KeepOpen, [], [elsewhere])
        expect(found).toMatchObject({ kind: 'blocks' })
        expect(found).not.toHaveProperty('keepOpenCost')
        expect(cells(found)).toEqual(['9,9'])
    })
})
