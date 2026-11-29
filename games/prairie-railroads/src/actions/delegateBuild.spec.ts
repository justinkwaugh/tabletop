import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { fixtureMap } from '../testing/state.js'
import { atFirstTurn, constructTrack } from '../testing/table.js'

const { CRIP, KP } = RailroadId

// A first turn's Construct Track, after growth, where the turn player controls no railroad
// able to build: the CRIP (track Ash–Birch) is funded and held by the given seats. The change
// runs before the card is played.
function delegating(
    cripOwnerSeats: number[],
    { drawn = false, change = (_state: HydratedPrairieGameState) => {} } = {}
) {
    const table = atFirstTurn(4, fixtureMap)
    const seats = table.state.turnManager.turnOrder
    table.edit((state) => {
        state.railroad(CRIP).owners = cripOwnerSeats.map((seat) => seats[seat])
        state.railroad(CRIP).treasury = 30
        change(state)
    })
    const actions = constructTrack(table, { drawn })
    return { table, actions, seats }
}

function fundKp(seat: number) {
    return (state: HydratedPrairieGameState) => {
        state.railroad(KP).owners = [state.turnManager.turnOrder[seat]]
        state.railroad(KP).treasury = 30
    }
}

describe('handing the build to another railroad', () => {
    it('is the only choice of a player who controls no railroad able to build', () => {
        const { table, seats } = delegating([1, 2])
        expect(table.state.machineState).toBe(MachineState.ConstructingTrack)
        expect(table.validActions(seats[0])).toEqual([ActionType.DelegateBuild])
        expect(() =>
            table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['birch-cedar'] })
        ).toThrow('You cannot build for this railroad')
    })

    it('lets the card’s player pick which of the tied controllers builds', () => {
        const { table, seats } = delegating([1, 2])
        const [delegation] = table.play({
            type: ActionType.DelegateBuild,
            railroadId: CRIP,
            builderId: seats[2]
        })
        expect(delegation).toMatchObject({
            playerId: seats[0],
            railroadId: CRIP,
            builderId: seats[2]
        })
        expect(table.state.delegation).toEqual({ railroadId: CRIP, builderId: seats[2] })
        expect(table.state.machineState).toBe(MachineState.DelegatedBuild)
        expect(table.state.activePlayerIds).toEqual([seats[2]])
        expect(table.validActions(seats[2])).toEqual([
            ActionType.BuildTrack,
            ActionType.BuildWesternBuild
        ])
    })

    it('lets the card’s player pick any railroad able to build', () => {
        const { table, seats } = delegating([1], { change: fundKp(2) })
        const [, build] = table.play({
            type: ActionType.DelegateBuild,
            railroadId: KP,
            builderId: seats[2]
        })
        expect(build).toMatchObject({
            type: ActionType.BuildTrack,
            source: ActionSource.System,
            playerId: seats[2],
            railroadId: KP,
            linkIds: ['fir-gum']
        })
    })

    it('refuses a builder who does not control the railroad', () => {
        const { table, seats } = delegating([1, 2])
        expect(() =>
            table.play({ type: ActionType.DelegateBuild, railroadId: CRIP, builderId: seats[3] })
        ).toThrow('Only a controlling shareholder can build')
    })

    it('refuses a railroad that cannot build', () => {
        const { table, seats } = delegating([1, 2])
        expect(() =>
            table.play({ type: ActionType.DelegateBuild, railroadId: KP, builderId: seats[0] })
        ).toThrow('KP cannot build')
    })

    it('refuses a player who controls a railroad able to build', () => {
        const table = atFirstTurn(4, fixtureMap)
        const seats = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.railroad(CRIP).treasury = 30
            fundKp(1)(state)
        })
        constructTrack(table)
        expect(() =>
            table.play({ type: ActionType.DelegateBuild, railroadId: KP, builderId: seats[1] })
        ).toThrow('You must build with a railroad you control')
    })

    it('has the chosen controller build, then ends the card player’s turn', () => {
        const { table, seats } = delegating([1, 2])
        table.play({ type: ActionType.DelegateBuild, railroadId: CRIP, builderId: seats[2] })
        const [build] = table.play({
            type: ActionType.BuildTrack,
            railroadId: CRIP,
            linkIds: ['birch-cedar']
        })
        expect(build).toMatchObject({ playerId: seats[2], metadata: { cost: 5 } })
        const state = table.hydrated
        expect(state.railroad(CRIP).treasury).toBe(25)
        expect(state.delegation).toBeUndefined()
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('is made by the game when one railroad and one controller are open', () => {
        const { actions, table, seats } = delegating([1])
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.DelegateBuild,
            source: ActionSource.System,
            playerId: seats[0],
            railroadId: CRIP,
            builderId: seats[1]
        })
        expect(table.state.activePlayerIds).toEqual([seats[1]])
    })
})
