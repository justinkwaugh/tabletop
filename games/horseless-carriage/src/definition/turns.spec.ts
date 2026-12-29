import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    GameResult,
    Prng,
    Visibility,
    assert,
    getPrng,
    latestPlayerUndoTarget,
    type GameAction
} from '@tabletop/common'
import { isFinishBuild, isReturnBuild } from '../actions/building.js'
import { isGrowDemand } from '../actions/cards.js'
import { isSellCars } from '../actions/selling.js'
import { isCloseMarket } from '../actions/years.js'
import { StationType, sharedSupply } from '../components/stations.js'
import { handOf } from '../model/demand.js'
import { HorselessGameStateValidator } from '../model/gameState.js'
import type { BuildOrder } from '../model/order.js'
import { BuildStatus } from '../model/playerState.js'
import { ABOVE, FIRST_LINE, factoryOf, orderOf, station } from '../testing/position.js'
import { Table, engine } from '../testing/table.js'
import { HorselessActionSchemas } from './actionSchemas.js'
import { ActionType } from './actions.js'
import { HorselessRuntime } from './runtime.js'
import { MachineState } from './states.js'

const ann = { kind: 'player', playerId: 'ann' } as const
const ben = { kind: 'player', playerId: 'ben' } as const
const spectator = { kind: 'spectator' } as const

const random = () => new Prng({ seed: 5, invocations: 0 })
const submit = (order: BuildOrder) => ({ type: ActionType.SubmitBuild, order })
const withdraw = { type: ActionType.WithdrawBuild, outOfTurn: true, sequenced: true }
const line = orderOf(FIRST_LINE, [], ABOVE)

/** The first building of the game, with bare floors so that the simplest line fits anywhere. */
function building(count = 3, hotseat = false): Table {
    const table = new Table(count, { hotseat })
    table.playBotUntil(
        ({ state }) => state.year === 1 && state.machineState === MachineState.Building,
        random()
    )
    table.edit((state) => {
        for (const player of state.players) player.factory = factoryOf(orderOf([]))
    })
    return table
}

function historyOf(table: Table, perspective: Visibility.Perspective): readonly GameAction[] {
    return Visibility.projectActionHistory({
        currentState: table.state,
        actions: table.processed,
        visibility: HorselessRuntime.visibility,
        perspective,
        replay: { game: table.game, runtime: HorselessRuntime }
    }).actions
}

function projected(table: Table, perspective: Visibility.Perspective) {
    assert(HorselessGameStateValidator.Check(table.state), 'Expected the complete state')
    return HorselessRuntime.visibility.state.project(table.state, perspective)
}

const statuses = (table: Table) =>
    table.hydrated.inEngineeringOrder().map(({ building: status }) => status)

describe('building at once', () => {
    it('waits for everyone and makes a plan final once all ahead have built', () => {
        const table = building()
        const [first, second, third] = table.hydrated.engineeringOrder
        expect(table.state.activePlayerIds).toEqual([first, second, third])
        expect(table.act(second, submit(line)).some(isFinishBuild)).toBe(false)
        expect(table.state.activePlayerIds).toEqual([first, third])
        expect(table.player(second).factory.stations).toEqual([])
        const finished = table.act(first, submit(line)).filter(isFinishBuild)
        expect(finished.map(({ builderId }) => builderId)).toEqual([first, second])
        expect(statuses(table)).toEqual([
            BuildStatus.Built,
            BuildStatus.Built,
            BuildStatus.Planning
        ])
        table.act(third, submit(line))
        expect(table.state.machineState).not.toBe(MachineState.Building)
    })

    it('calls back only the player whose tile was taken, with the plan still there', () => {
        const table = building()
        const [first, second, third] = table.hydrated.engineeringOrder
        table.edit((state) => {
            const { factory } = state.getPlayerState(third)
            const spare = sharedSupply(StationType.FamilyLine, 3)
            assert(spare !== undefined, 'Mainlines are limited')
            expect(state.supplyLeft(StationType.FamilyLine)).toBe(spare)
            for (let taken = 1; taken < spare; taken++) {
                factory.stations.push(station(`0-${taken}`, StationType.FamilyLine, 20, 20 * taken))
            }
        })
        table.act(second, submit(line))
        const processed = table.act(first, submit(line))
        const returned = processed.find(isReturnBuild)
        expect(returned).toMatchObject({
            builderId: second,
            missing: [StationType.FamilyLine]
        })
        const seenBy = (perspective: Visibility.Perspective) =>
            historyOf(table, perspective).find(({ id }) => id === returned?.id)
        expect(seenBy({ kind: 'player', playerId: second })).toHaveProperty('missing')
        for (const perspective of [{ kind: 'player', playerId: first } as const, spectator]) {
            expect(seenBy(perspective)).toMatchObject({ builderId: second })
            expect(seenBy(perspective)).not.toHaveProperty('missing')
        }
        expect(table.state.activePlayerIds).toEqual([second, third])
        expect(table.player(second)).toMatchObject({
            building: BuildStatus.Returned,
            order: line
        })
        expect(() => table.act(second, submit(line))).toThrow(/soldOut|left/i)
        table.act(second, submit(orderOf([], [], ABOVE)))
        expect(table.player(second).building).toBe(BuildStatus.Built)
    })

    it('lets a player take a waiting plan back, though it is not their turn', () => {
        const table = building()
        const [first, second] = table.hydrated.engineeringOrder
        table.act(second, submit(line))
        expect(engine.getValidActionTypesForPlayer(table.game, table.state, second)).toEqual([
            ActionType.WithdrawBuild
        ])
        table.act(second, withdraw)
        expect(table.state.activePlayerIds).toContain(second)
        expect(table.player(second).order).toEqual(line)
        expect(() => table.act(second, withdraw)).toThrow()
        table.act(first, submit(line))
        expect(() => table.act(first, withdraw)).toThrow()
    })

    it('asks hotseat players one after the other', () => {
        const table = building(3, true)
        const order = table.hydrated.engineeringOrder
        for (const playerId of order) {
            expect(table.state.activePlayerIds).toEqual([playerId])
            table.act(playerId, submit(line))
        }
        expect(table.state.machineState).not.toBe(MachineState.Building)
    })

    it('shows a waiting plan to its player alone', () => {
        const table = building()
        const waiting = table.hydrated.engineeringOrder[1]
        table.act(waiting, submit(line))
        const own = { kind: 'player', playerId: waiting } as const
        const rival = { kind: 'player', playerId: table.hydrated.engineeringOrder[0] } as const
        const planOf = (perspective: Visibility.Perspective) =>
            projected(table, perspective).players.find(({ playerId }) => playerId === waiting)
                ?.order
        expect(planOf(own)).toEqual(line)
        for (const perspective of [rival, spectator]) {
            expect(planOf(perspective)).toBeUndefined()
            expect(historyOf(table, perspective).at(-1)).not.toHaveProperty('order')
        }
        expect(historyOf(table, own).at(-1)).toHaveProperty('order', line)
    })

    it('can be undone until somebody else’s plan has come out', () => {
        const table = building()
        const [first, second, third] = table.hydrated.engineeringOrder
        const target = (playerId: string) => latestPlayerUndoTarget(table.processed, playerId)?.type
        table.act(first, submit(line))
        expect(target(first)).toBe(ActionType.SubmitBuild)
        table.act(third, submit(line))
        expect(target(third)).toBe(ActionType.SubmitBuild)
        table.act(second, submit(line))
        for (const playerId of [first, second, third]) expect(target(playerId)).toBeUndefined()
    })

    it('runs on the player’s own screen up to where it needs a hidden plan', () => {
        const table = building()
        const [first, second, third] = table.hydrated.engineeringOrder
        const run = (playerId: string) => {
            const perspective = { kind: 'player', playerId } as const
            const action = {
                id: 'mine',
                gameId: table.game.id,
                source: ActionSource.User,
                playerId,
                simultaneousGroupId: 'build-1',
                ...submit(line)
            }
            return engine.executeAction({
                game: table.game,
                state: projected(table, perspective),
                action,
                perspective
            }).updatedState
        }
        for (const playerId of [first, third]) {
            const seen = run(playerId).players.find((player) => player.playerId === playerId)
            expect(seen?.building).toBe(
                playerId === first ? BuildStatus.Built : BuildStatus.Submitted
            )
        }
        table.act(second, submit(line))
        let thrown: unknown
        try {
            run(first)
        } catch (error) {
            thrown = error
        }
        expect(Visibility.isUnavailableProjectedValueError(thrown)).toBe(true)
    })
})

describe('hidden information', () => {
    it('registers every action type for projection', () => {
        expect(Object.keys(HorselessActionSchemas).toSorted()).toEqual(
            Object.values(ActionType).toSorted()
        )
    })

    it('keeps a played card face down until all of them turn over', () => {
        const table = new Table(3).playBotTo(MachineState.PlayingCards, random())
        const [first, ...others] = table.hydrated.engineeringOrder
        const [card] = handOf(table.hydrated, table.player(first)).filter(({ year }) => year === 1)
        table.act(first, { type: ActionType.PlayCard, cardId: card.id, quadrant: 3 })
        const seen = (playerId: string) =>
            projected(table, { kind: 'player', playerId }).cardsInPlay[0]
        expect(seen(first)).toEqual({ playerId: first, quadrant: 3, cardId: card.id })
        expect(seen(others[0])).toEqual({ playerId: first, quadrant: 3 })
        expect(latestPlayerUndoTarget(table.processed, first)?.type).toBe(ActionType.PlayCard)
        const sample = HorselessRuntime.exploration.createFromProjectedState({
            game: table.game,
            state: projected(table, { kind: 'player', playerId: others[0] }),
            actions: [],
            perspective: { kind: 'player', playerId: others[0] },
            random: getPrng(5)
        })
        expect(HorselessGameStateValidator.Check(sample)).toBe(true)
        for (const playerId of others) table.playBot(random(), playerId)
        expect(table.last(isGrowDemand).metadata?.cards[0].cardId).toBe(card.id)
        expect(latestPlayerUndoTarget(table.processed, others[1])).toBeUndefined()
    })

    it('replays whole games for everyone', () => {
        const table = new Table(3)
        table.playBotUntil(({ state }) => state.year === 3, random())
        for (const perspective of [ann, ben, spectator]) {
            expect(historyOf(table, perspective)).toHaveLength(table.processed.length)
        }
    })
})

describe('selling', () => {
    /** Two sellers with the simplest line, in a market with buyers in one corner. */
    function selling(cars: number): { table: Table; sellers: string[] } {
        const table = building()
        const [first, second, third] = table.hydrated.engineeringOrder
        table.edit((state) => {
            state.market = []
            state.openNiche(0, 0).buyers.family = cars
            state.openNiche(1, 0).buyers.family = cars
            for (const player of state.players) player.assembly = 1
        })
        table.act(first, submit(line))
        table.act(second, submit(orderOf([], [], ABOVE)))
        table.act(third, submit(line))
        return { table, sellers: [third, first] }
    }

    it('goes round from the highest sales focus, skipping whoever can sell nothing', () => {
        const { table, sellers } = selling(2)
        expect(table.state.machineState).toBe(MachineState.Selling)
        expect(table.active).toBe(sellers[0])
        table.playBot(random())
        expect(table.active).toBe(sellers[1])
        table.playBot(random())
        expect(table.state.machineState).not.toBe(MachineState.Selling)
    })

    it('makes a sale that leaves no choice by itself', () => {
        const { table, sellers } = selling(2)
        table.edit((state) => {
            for (const player of state.players) player.assembly = 2
            state.openNiche(0, 0).buyers.family = 3
            state.openNiche(1, 0).buyers.family = 1
        })
        const { factory } = table.player(sellers[0])
        const [, dealer] = factory.stations
        const rect = { x: 0, y: 0, width: 2, height: 1 }
        const sale = { type: ActionType.SellCars, dealerId: dealer.id, window: rect }
        table.act(sellers[0], { ...sale, niche: { x: 1, y: 0 } })
        table.act(sellers[1], { ...sale, niche: { x: 0, y: 0 } })
        const sales = table.processed.filter(isSellCars)
        expect(sales.map(({ source, metadata }) => [source, metadata?.sold.family])).toEqual([
            [ActionSource.User, 1],
            [ActionSource.User, 2],
            [ActionSource.System, 1]
        ])
        expect(table.state.machineState).not.toBe(MachineState.Selling)
    })
})

describe('the end of the game', () => {
    function lastSales(wealth: Record<string, number>): Table {
        const table = new Table(3).playBotUntil(
            ({ state }) => state.year === 2 && state.machineState === MachineState.Building,
            random()
        )
        table.edit((state) => {
            state.timecard = { clocks: 0, flipped: true }
            state.market = []
            for (const player of state.players) player.wealth = wealth[player.playerId]
        })
        return table.playBotUntil(({ state }) => state.result !== undefined, random())
    }

    it('comes after the sales once the timecard lies on its back', () => {
        const table = lastSales({ ann: 5, ben: 30, cleo: 12 })
        expect(table.state).toMatchObject({
            machineState: MachineState.EndOfGame,
            year: 2,
            result: GameResult.Win,
            winningPlayerIds: ['ben']
        })
        expect(table.last(isCloseMarket).metadata).toMatchObject({ winnerId: 'ben', year: 2 })
        expect(HorselessRuntime.scoring.finalScores(table.state)).toEqual({
            ann: 5,
            ben: 30,
            cleo: 12
        })
    })

    it('gives a tie to the higher sales focus', () => {
        const table = lastSales({ ann: 30, ben: 30, cleo: 12 })
        const winner = table.hydrated.salesOrder.find((playerId) => playerId !== 'cleo')
        expect(table.state.winningPlayerIds).toEqual([winner])
    })
})
