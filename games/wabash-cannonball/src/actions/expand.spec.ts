import { describe, expect, it } from 'vitest'
import { ActionSource, assertExists } from '@tabletop/common'
import { BALTIMORE, CHICAGO, neighboringHexes, type HexId } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { buildChoices, buildCost } from '../model/expansion.js'
import { railroadIncome } from '../model/network.js'
import { openedTable, type Table } from '../testing/table.js'

function expand(table: Table, railroadId?: RailroadId) {
    return table.act(table.active, {
        type: ActionType.Expand,
        ...(railroadId ? { railroadId } : {})
    })
}

function build(table: Table, hexId: HexId) {
    return table.act(table.active, { type: ActionType.BuildTrack, hexId })
}

function firstChoice(table: Table, railroadId: RailroadId): HexId {
    const state = table.hydrated
    const [hexId] = buildChoices(state, railroadId, state.expansion?.built.length ?? 0)
    assertExists(hexId, 'The railroad has a hex to build')
    return hexId
}

function fund(table: Table, railroadId: RailroadId, treasury: number) {
    table.edit((state) => {
        state.railroad(railroadId).treasury = treasury
    })
}

function joinTrack(table: Table, railroadId: RailroadId, hexId: HexId) {
    const neighbor = neighboringHexes(hexId).find((id) => id !== hexId)
    assertExists(neighbor, 'Every hex has a neighbour')
    table.edit((state) => {
        const track = state.railroad(railroadId).track
        if (!track.includes(neighbor)) {
            track.push(neighbor)
        }
    })
}

describe('Expansion (Expansion)', () => {
    it('moves its marker one box and builds for a railroad the player holds a share in', () => {
        const table = openedTable()
        const player = table.seat(0)
        expand(table, RailroadId.PA)
        expect(table.state.decisions[Decision.Expansion]).toBe(1)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.Expand,
            metadata: { marker: 1 }
        })
        expect(table.state.machineState).toBe(MachineState.Expanding)
        expect(table.state.expansion).toEqual({ railroadId: RailroadId.PA, built: [] })
        expect(table.active).toBe(player)
    })

    it('is refused for a railroad the player holds no share in', () => {
        const table = openedTable()
        expect(() => expand(table, RailroadId.NYC)).toThrow('You hold no share in that railroad')
    })

    it('is refused once its marker is in End', () => {
        const table = openedTable()
        table.edit((state) => {
            state.decisions[Decision.Expansion] = 5
        })
        expect(() => expand(table, RailroadId.PA)).toThrow('The Expansion marker is in End')
    })

    it('builds one track per action, paid from the treasury, its income added', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        expand(table, RailroadId.PA)
        const hexId = firstChoice(table, RailroadId.PA)
        const cost = buildCost(table.hydrated, RailroadId.PA, hexId)
        const income = railroadIncome(table.hydrated, RailroadId.PA)
        build(table, hexId)
        const after = table.hydrated
        expect(after.railroad(RailroadId.PA).track).toContain(hexId)
        expect(after.railroad(RailroadId.PA).treasury).toBe(20 - cost)
        expect(after.expansion?.built).toEqual([hexId])
        expect(table.lastAction()).toMatchObject({
            type: ActionType.BuildTrack,
            hexId,
            metadata: {
                railroadId: RailroadId.PA,
                cost,
                incomeGain: railroadIncome(after, RailroadId.PA) - income,
                incomeAfter: railroadIncome(after, RailroadId.PA)
            }
        })
        expect(table.state.machineState).toBe(MachineState.Expanding)
    })

    it('adds Chicago’s income when the track enters it', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        joinTrack(table, RailroadId.PA, CHICAGO)
        expand(table, RailroadId.PA)
        build(table, CHICAGO)
        expect(table.lastAction()).toMatchObject({ metadata: { cost: 3, incomeGain: 7 } })
    })

    it('is refused a hex not next to the railroad’s own track (rulings: connection)', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        expand(table, RailroadId.PA)
        expect(() => build(table, CHICAGO)).toThrow(
            'New track must be next to the railroad’s own track'
        )
    })

    it('is refused another railroad’s start city', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        joinTrack(table, RailroadId.PA, BALTIMORE)
        expand(table, RailroadId.PA)
        expect(() => build(table, BALTIMORE)).toThrow(
            'No railroad may enter another railroad’s start city'
        )
    })

    it('is refused a hex the treasury cannot pay for', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 2)
        joinTrack(table, RailroadId.PA, CHICAGO)
        expand(table, RailroadId.PA)
        expect(() => build(table, CHICAGO)).toThrow('The treasury cannot pay $3')
    })

    it('ends by itself at three track, recorded by CompleteExpansion (rulings: one track per action)', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 100)
        expand(table, RailroadId.PA)
        const built = [0, 1, 2].map(() => {
            const hexId = firstChoice(table, RailroadId.PA)
            build(table, hexId)
            return hexId
        })
        expect(table.lastAction()).toMatchObject({
            type: ActionType.CompleteExpansion,
            source: ActionSource.System,
            metadata: { railroadId: RailroadId.PA, built, enteredChicago: false }
        })
        expect(table.state.expansion).toBeUndefined()
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('is refused a fourth track', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 100)
        expand(table, RailroadId.PA)
        const hexId = firstChoice(table, RailroadId.PA)
        table.edit((state) => {
            const expansion = state.expansion
            assertExists(expansion, 'The Expansion is under way')
            expansion.built = ['first', 'second', 'third']
        })
        expect(() => build(table, hexId)).toThrow('An Expansion builds at most three track')
    })

    it('ends when the player chooses', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        expand(table, RailroadId.PA)
        const hexId = firstChoice(table, RailroadId.PA)
        build(table, hexId)
        table.act(table.active, { type: ActionType.EndExpansion })
        expect(table.lastAction()).toMatchObject({
            type: ActionType.EndExpansion,
            metadata: { railroadId: RailroadId.PA, built: [hexId], enteredChicago: false }
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('ends by itself when the railroad can build nothing', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 0)
        expand(table, RailroadId.PA)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.CompleteExpansion,
            metadata: { railroadId: RailroadId.PA, built: [] }
        })
        expect(table.active).toBe(table.seat(1))
    })

    it('records a Chicago entry for the Chicago Dividend', () => {
        const table = openedTable()
        fund(table, RailroadId.PA, 20)
        joinTrack(table, RailroadId.PA, CHICAGO)
        expand(table, RailroadId.PA)
        build(table, CHICAGO)
        table.act(table.active, { type: ActionType.EndExpansion })
        const ended = table.processed.findIndex((action) => action.type === ActionType.EndExpansion)
        expect(table.processed[ended]).toMatchObject({ metadata: { enteredChicago: true } })
        expect(table.processed[ended + 1]).toMatchObject({
            type: ActionType.PayChicagoDividend,
            metadata: { railroadId: RailroadId.PA }
        })
    })

    it('may be taken with no railroad (rulings: taking a Decision and doing nothing)', () => {
        const table = openedTable()
        expand(table)
        expect(table.state.decisions[Decision.Expansion]).toBe(1)
        expect(table.state.expansion).toBeUndefined()
        expect(table.active).toBe(table.seat(1))
    })
})
