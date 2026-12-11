import { Prng } from '@tabletop/common'
import { isBuyLand } from './settlement.js'
import { describe, expect, it } from 'vitest'
import { LAND_HEX_IDS, hex } from '../components/map.js'
import { NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { buyBlock, saleBlock } from '../model/land.js'
import { Table } from '../testing/table.js'

function settling(): Table {
    return new Table(3).playBotUntil(MachineState.Settlement, new Prng({ seed: 3, invocations: 0 }))
}

function buyable(table: Table, playerId: string) {
    const hexId = LAND_HEX_IDS.find((id) => buyBlock(table.hydrated, playerId, id) === undefined)
    if (!hexId) throw new Error('Nothing to buy')
    return hexId
}

describe('a settlement turn', () => {
    it('ends with the purchase when nothing is left to do', () => {
        const table = settling()
        // Barahshum's owner may still dissolve it, so their turn would stay open.
        while (table.hydrated.nation(NationId.Barahshum).ownerPlayerId === table.active) {
            table.act(table.active, { type: ActionType.PassSettlement })
        }
        const buyer = table.active
        table.act(buyer, { type: ActionType.BuyLand, hexId: buyable(table, buyer) })

        const bought = table.lastAction()
        expect(isBuyLand(bought) && bought.metadata).toMatchObject({ endedTurn: true })
        expect(table.active).not.toBe(buyer)
        expect(table.state.settlement?.turn).toEqual({ bought: false, acted: false })
    })

    it('stays open after a purchase while the buyer can still sell', () => {
        const table = settling()
        const buyer = table.active
        const kingdom = hex(LAND_HEX_IDS[0]).kingdom
        const seeded = LAND_HEX_IDS.filter((id) => hex(id).kingdom === kingdom).slice(0, 2)
        table.edit((state) => {
            for (const id of seeded) state.land[id] = { playerId: buyer, flipped: false }
        })
        const owned = table.hydrated
        expect(LAND_HEX_IDS.some((id) => saleBlock(owned, buyer, [id]) === undefined)).toBe(true)
        table.act(buyer, { type: ActionType.BuyLand, hexId: buyable(table, buyer) })

        const bought = table.lastAction()
        expect(isBuyLand(bought) && bought.metadata).not.toHaveProperty('endedTurn')
        expect(table.active).toBe(buyer)
        expect(table.state.settlement?.turn).toEqual({ bought: true, acted: true })
    })
})
