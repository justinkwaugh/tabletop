import { describe, expect, it } from 'vitest'
import { Prng, type GameAction } from '@tabletop/common'
import {
    ActionType,
    HEXES,
    isBuyLand,
    isDigCanal,
    isDistributeWater,
    isSellLand
} from '@tabletop/ur-1830-bc'
import { Table } from '@tabletop/ur-1830-bc/testing'
import { describeAction } from './describe.js'
import { tracedAreas, tracedCanals } from './trace.js'

const nameOf = (playerId: string) => playerId.toUpperCase()

// A bot game played to its end, every action the engine processed.
function finishedRecord(): GameAction[] {
    const table = new Table(4, 5)
    const random = new Prng({ seed: 5, invocations: 0 })
    for (let move = 0; move < 4000 && table.state.result === undefined; move++) {
        table.playBot(random)
    }
    expect(table.state.result).toBeDefined()
    return table.processed
}

describe('history lines and traces', () => {
    const actions = finishedRecord()

    it('describe every kind of action the game played without failing', () => {
        const kinds = new Set<string>()
        for (const action of actions) {
            const line = describeAction(action, nameOf)
            if (line !== undefined) {
                expect(line.trim()).not.toBe('')
                expect(line).not.toMatch(/undefined|NaN|\[object/)
                kinds.add(action.type)
            }
        }
        for (const type of [ActionType.BuyLand, ActionType.PayTribute, ActionType.DigCanal]) {
            expect(kinds.has(type), type).toBe(true)
        }
    })

    it('name the player unless the line sits under their own turn', () => {
        const bought = actions.find(isBuyLand)!
        expect(describeAction(bought, nameOf)).toMatch(new RegExp(`^${nameOf(bought.playerId!)} `))
        expect(describeAction(bought, nameOf, { actor: bought.playerId })).toMatch(/^Settled /)
    })

    it('trace only real areas, and the ones each action happened in', () => {
        for (const action of actions) {
            for (const hexId of tracedAreas(action)) expect(HEXES).toHaveProperty(hexId)
        }
        const bought = actions.find(isBuyLand)!
        expect(tracedAreas(bought)).toEqual([bought.hexId])
        const sold = actions.find(isSellLand)
        if (sold) expect(tracedAreas(sold)).toEqual(sold.hexIds)
        const dug = actions.find(isDigCanal)
        if (dug) {
            expect(tracedAreas(dug)).toEqual([])
            expect(tracedCanals(dug)).toHaveLength(dug.path.length - 1)
        }
        const watered = actions.find(isDistributeWater)
        if (watered) expect(tracedAreas(watered)[0]).toBe(watered.hexId)
        const pass = actions.find((action) => action.type === ActionType.PassSettlement)
        if (pass) expect(tracedAreas(pass)).toEqual([])
    })
})
