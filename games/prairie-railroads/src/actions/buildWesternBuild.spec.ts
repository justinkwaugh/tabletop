import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { FIXTURE_MAP } from '../maps/fixture/data.js'
import { PrairieMap } from '../maps/prairieMap.js'
import { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { westernBuildCost } from '../model/westernBuilds.js'
import { built, fixtureMap } from '../testing/state.js'
import { atFirstTurn, constructTrack } from '../testing/table.js'

const { CRIP, ATSF, KP } = RailroadId

// A first turn's Construct Track, after growth, with the CRIP (track Ash–Birch, beside box
// West A) funded and held by the turn player; the change runs before the card is played.
function constructing(
    treasury: number,
    { drawn = false, change = (_state: HydratedPrairieGameState) => {} } = {}
) {
    const table = atFirstTurn(4, fixtureMap)
    table.edit((state) => {
        state.railroad(CRIP).treasury = treasury
        change(state)
    })
    const actions = constructTrack(table, { drawn })
    return { table, actions, seats: table.state.turnManager.turnOrder }
}

const westA = { type: ActionType.BuildWesternBuild, railroadId: CRIP, boxId: 'west-a' }

describe('a Western Build', () => {
    it('costs $15, then $5 more for every Western Build already on the board, up to $40', () => {
        expect([0, 1, 2, 3, 4, 5].map(westernBuildCost)).toEqual([15, 20, 25, 30, 35, 40])
    })

    it('is offered with a personal Construct Track beside a segment the railroad built', () => {
        const { table, seats } = constructing(30)
        expect(table.validActions(seats[0])).toEqual([
            ActionType.BuildTrack,
            ActionType.BuildWesternBuild
        ])
        expect(table.hydrated.westernBuildChoices(seats[0])).toEqual([
            { railroadId: CRIP, boxId: 'west-a' }
        ])
    })

    it('is paid from the treasury, adds $25 of value and no income, and ends the turn', () => {
        const { table, seats } = constructing(30)
        const before = table.hydrated
        const [build] = table.play(westA)
        const state = table.hydrated
        expect(build).toMatchObject({ metadata: { cost: 15 } })
        expect(state.railroad(CRIP).treasury).toBe(15)
        expect(state.westernBuilds).toEqual([{ boxId: 'west-a', railroadId: CRIP }])
        expect(state.value(CRIP)).toBe(before.value(CRIP) + 25)
        expect(state.income(CRIP)).toBe(before.income(CRIP))
        expect(state.cardInPlay).toBeUndefined()
        expect(state.machineState).toBe(MachineState.ChoosingCard)
        expect(state.turnPlayerId()).toBe(seats[1])
    })

    it('costs $5 more once another Western Build is on the board', () => {
        const { table } = constructing(30, {
            change: (state) => state.westernBuilds.push({ boxId: 'west-c', railroadId: ATSF })
        })
        const [build] = table.play(westA)
        expect(build).toMatchObject({ metadata: { cost: 20 } })
        expect(table.hydrated.railroad(CRIP).treasury).toBe(10)
    })

    it('pays that railroad’s shareholders its income divided by five, rounded up, a share', () => {
        const { table, seats } = constructing(30, {
            change: (state) => {
                const [first, second, third] = state.turnManager.turnOrder
                state.railroad(CRIP).owners = [first, first, second]
                state.railroad(KP).owners = [third]
                state.railroad(KP).treasury = 0
                state.track.push(...built(CRIP, 'birch-cedar', 'cedar-elm'))
            }
        })
        const before = table.hydrated
        // Cedar grew on this Construct Track: $1 + $4 + $6.
        expect(before.income(CRIP)).toBe(11)
        const [build] = table.play(westA)
        const cash = (playerId: string) =>
            table.hydrated.getPlayerState(playerId).cash - before.getPlayerState(playerId).cash
        expect(build).toMatchObject({
            metadata: {
                perShare: 3,
                payouts: seats.map((playerId, seat) => ({
                    playerId,
                    amount: [6, 3, 0, 0][seat]
                }))
            }
        })
        expect(seats.map(cash)).toEqual([6, 3, 0, 0])
    })

    it('is not one of the Pay Dividends cards', () => {
        const { table } = constructing(30)
        table.play(westA)
        expect(table.hydrated.dividendsPlayed()).toBe(0)
    })

    it('refuses a drawn Construct Track', () => {
        const { table, seats } = constructing(30, { drawn: true })
        expect(table.validActions(seats[0])).toEqual([ActionType.BuildTrack])
        expect(() => table.play(westA)).toThrow('A drawn Construct Track builds a single segment')
    })

    it('refuses a second Western Build for one railroad', () => {
        const { table } = constructing(30, {
            change: (state) => {
                state.westernBuilds.push({ boxId: 'west-c', railroadId: CRIP })
                state.track = state.track.filter((link) => link.linkId !== 'ash-hazel')
                state.track.push(...built(CRIP, 'ash-hazel'))
            }
        })
        expect(() => table.play(westA)).toThrow('The railroad already has a Western Build')
    })

    it('refuses a box another railroad has taken', () => {
        const { table } = constructing(30, {
            change: (state) => state.westernBuilds.push({ boxId: 'west-a', railroadId: ATSF })
        })
        expect(() => table.play(westA)).toThrow('That Western Build box is taken')
    })

    it('refuses a box beside a segment the railroad has not built', () => {
        const { table } = constructing(30)
        expect(() => table.play({ ...westA, boxId: 'west-c' })).toThrow(
            'The railroad has not built the segment beside that box'
        )
    })

    it('refuses a railroad that cannot pay for it', () => {
        const { table } = constructing(14)
        expect(() => table.play(westA)).toThrow('The railroad cannot pay for a Western Build')
    })

    it('refuses a railroad the builder does not control', () => {
        const { table } = constructing(30, {
            change: (state) => {
                state.railroad(ATSF).owners = [state.turnManager.turnOrder[1]]
                state.railroad(ATSF).treasury = 30
            }
        })
        expect(() =>
            table.play({ type: ActionType.BuildWesternBuild, railroadId: ATSF, boxId: 'west-c' })
        ).toThrow('You cannot build for this railroad')
    })

    it('is the whole build: a segment built this turn cannot carry one', () => {
        // A box beside Fir–Gum, the one segment the KP (track Gum–Juniper) may build, so the
        // build is made for the player as the only legal answer.
        const boxBesideFirGum = new PrairieMap({
            ...FIXTURE_MAP,
            westernBuildBoxes: [{ id: 'west-c', linkId: 'fir-gum' }]
        })
        const table = atFirstTurn(4, boxBesideFirGum)
        table.edit((state) => {
            state.railroad(KP).treasury = 30
        })
        const actions = constructTrack(table)
        const seats = table.state.turnManager.turnOrder
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.BuildTrack,
            railroadId: KP,
            linkIds: ['fir-gum']
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingCard)
        expect(table.validActions(seats[0])).toEqual([])
        expect(() =>
            table.play(
                { type: ActionType.BuildWesternBuild, railroadId: KP, boxId: 'west-c' },
                seats[0]
            )
        ).toThrow()
    })

    it('may be made by a delegated builder with a personal Construct Track', () => {
        const table = atFirstTurn(4, fixtureMap)
        const [, builder] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.railroad(CRIP).owners = [builder]
            state.railroad(CRIP).treasury = 30
        })
        constructTrack(table)
        expect(table.state.machineState).toBe(MachineState.DelegatedBuild)
        expect(table.validActions(builder)).toEqual([
            ActionType.BuildTrack,
            ActionType.BuildWesternBuild
        ])
        const [build] = table.play(westA, builder)
        expect(build).toMatchObject({ playerId: builder, metadata: { cost: 15 } })
        expect(table.state.delegation).toBeUndefined()
    })

    it('is made by the game when it is the only build open', () => {
        const { actions, seats } = constructing(30, {
            change: (state) => state.track.push(...built(KP, 'birch-cedar', 'birch-dogwood'))
        })
        expect(actions.at(-1)).toMatchObject({
            type: ActionType.BuildWesternBuild,
            source: ActionSource.System,
            playerId: seats[0],
            railroadId: CRIP,
            boxId: 'west-a'
        })
    })
})
