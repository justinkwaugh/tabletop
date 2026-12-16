import { describe, expect, it } from 'vitest'
import { Prng, type Visibility } from '@tabletop/common'
import { ActionType } from './actions.js'
import { GameLength } from './gameConfig.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { FoodChainGameStateValidator } from '../model/gameState.js'
import { Table } from '../testing/table.js'

const CONFIG = { config: {} }

function seenBy(table: Table, perspective: Visibility.Perspective) {
    return FoodChainRuntime.visibility.state.project(table.state, perspective, CONFIG)
}

function chainOf(table: Table, perspective: Visibility.Perspective, playerId: string) {
    const chain = seenBy(table, perspective).players.find((entry) => entry.playerId === playerId)
    if (!chain) throw Error(`No chain ${playerId}`)
    return chain
}

describe('what a player is shown', () => {
    it('keeps a chosen reserve card to its owner', () => {
        const table = new Table(3, 11)
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(MachineState.ChoosingReserve, random)
        const chooser = table.active
        table.playBot(random)
        const [rival] = table.state.players
            .map((player) => player.playerId)
            .filter((playerId) => playerId !== chooser)

        const own = table.state.players.find((player) => player.playerId === chooser)?.reserve
        expect(own).toBeDefined()
        expect(chainOf(table, { kind: 'player', playerId: chooser }, chooser).reserve).toBe(own)
        expect(chainOf(table, { kind: 'player', playerId: rival }, chooser).reserve).toBeUndefined()
        expect(chainOf(table, { kind: 'spectator' }, chooser).reserve).toBeUndefined()
    })

    it('keeps a settled structure face down until all are opened', () => {
        const table = new Table(3, 11)
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(MachineState.Working, random)
        table.playBotUntil(MachineState.Restructuring, random, 2000)
        const settled = table.active
        table.playBot(random)
        expect(table.state.machineState).toBe(MachineState.Restructuring)
        const [rival] = table.state.players
            .map((player) => player.playerId)
            .filter((playerId) => playerId !== settled)

        const own = table.state.players.find((player) => player.playerId === settled)?.structure
        expect(own).toBeDefined()
        expect(chainOf(table, { kind: 'player', playerId: settled }, settled).structure).toEqual(
            own
        )
        expect(
            chainOf(table, { kind: 'player', playerId: rival }, settled).structure
        ).toBeUndefined()

        table.playBotUntil(MachineState.Working, random)
        const opened = table.processed.findLast(
            (action) => action.type === ActionType.OpenStructures
        )
        expect(opened?.revealsInfo).toBe(true)
        for (const player of table.state.players) expect(player.structure).toBeUndefined()
    })
})

describe('a hypothetical game started from what a spectator sees', () => {
    function explored(length: GameLength) {
        const table = new Table(3, 11, undefined, { game: length })
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(MachineState.Working, random)
        const exploration = FoodChainRuntime.exploration
        if (!exploration?.createFromProjectedState) throw Error('No exploration population')
        return exploration.createFromProjectedState({
            game: table.game,
            state: seenBy(table, { kind: 'spectator' }),
            actions: [],
            perspective: { kind: 'spectator' },
            random: random.random
        })
    }

    it('gives every chain a reserve card when the game is played with them', () => {
        const state = explored(GameLength.Full)
        expect(state.players.every((player) => player.reserve !== undefined)).toBe(true)
        expect(FoodChainGameStateValidator.Check(state)).toBe(true)
    })

    it('gives none in a game played without them', () => {
        const state = explored(GameLength.Introductory)
        expect(state.players.every((player) => player.reserve === undefined)).toBe(true)
    })
})
