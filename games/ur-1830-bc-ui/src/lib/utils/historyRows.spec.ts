import { describe, expect, it } from 'vitest'
import { Prng, type GameAction } from '@tabletop/common'
import { isCollectHarvests, isPayTribute, isUseHarvest } from '@tabletop/ur-1830-bc'
import { Table } from '@tabletop/ur-1830-bc/testing'
import { harvestTable, tributeRows } from './historyRows.js'

// A bot game's record, every action the engine processed.
function playedRecord(players: number, seed: number, moves: number): GameAction[] {
    const table = new Table(players, seed)
    const random = new Prng({ seed, invocations: 0 })
    for (let move = 0; move < moves && table.state.result === undefined; move++) {
        table.playBot(random)
    }
    return table.processed
}

const total = (amounts: readonly { amount: number }[]) =>
    amounts.reduce((sum, entry) => sum + entry.amount, 0)

describe('the history tables', () => {
    const actions = playedRecord(4, 5, 600)

    it('pays each tribute to one row per payee, every nation listed', () => {
        const tributes = actions.filter(isPayTribute).flatMap((action) => {
            return action.metadata ? [action.metadata.tributes] : []
        })
        expect(tributes.length).toBeGreaterThan(0)
        for (const paid of tributes) {
            const rows = tributeRows(paid)
            expect(total(rows)).toBe(total(paid))
            expect(rows.flatMap((row) => row.nations).toSorted()).toEqual(
                paid.map((tribute) => tribute.nationId).toSorted()
            )
            const payees = rows.map((row) => row.kingdomId ?? row.playerId)
            expect(new Set(payees).size).toBe(payees.length)
        }
    })

    it('draws each harvest with its owners paid and every state that harvested', () => {
        const starts = actions.flatMap((action, index) =>
            isCollectHarvests(action) ? [index] : []
        )
        expect(starts.length).toBeGreaterThan(0)
        for (const start of starts) {
            const collect = actions[start]
            const uses: GameAction[] = []
            for (const action of actions.slice(start + 1)) {
                if (!isUseHarvest(action)) break
                uses.push(action)
            }
            const table = harvestTable([collect, ...uses])
            if (!table || !isCollectHarvests(collect) || !collect.metadata) throw Error('No table')
            expect(table.collectId).toBe(collect.id)
            expect(total(table.owners)).toBe(total(collect.metadata.owners))
            expect(table.owners.every((owner) => owner.amount > 0)).toBe(true)
            const harvested = collect.metadata.harvests.filter((harvest) => harvest.amount > 0)
            expect(table.rows.map((row) => row.kingdomId)).toEqual(
                harvested.map((harvest) => harvest.kingdomId)
            )
            for (const row of table.rows) {
                if (!row.use || row.use.store) continue
                expect(total(row.use.shares) + row.use.toTreasury).toBe(row.amount)
            }
        }
    })
})
