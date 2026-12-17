import { describe, expect, it } from 'vitest'
import {
    Prng,
    Visibility,
    assert,
    assertExists,
    type GameAction,
    type GameConfig
} from '@tabletop/common'
import { isChooseReserve } from '../actions/setup.js'
import { isOpenStructures, isSubmitStructure } from '../actions/structure.js'
import { CASH_FOR_RESERVE_PEEK } from '../components/setup.js'
import { Board } from '../model/board.js'
import {
    FoodChainGameStateValidator,
    FoodChainProjectedStateValidator,
    HydratedFoodChainGameState,
    type FoodChainGameState
} from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { goods } from '../testing/position.js'
import { Table, engine } from '../testing/table.js'
import { ActionType } from './actions.js'
import { reserveChoices } from './contents.js'
import { GameLength, rulesOf } from './gameConfig.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'

const SPECTATOR: Visibility.Perspective = { kind: 'spectator' }

function playing(playerId: string): Visibility.Perspective {
    return { kind: 'player', playerId }
}

function perspectivesOn(table: Table): Visibility.Perspective[] {
    return [SPECTATOR, ...table.state.players.map((player) => playing(player.playerId))]
}

function isChain(perspective: Visibility.Perspective, playerId: string): boolean {
    return perspective.kind === 'player' && perspective.playerId === playerId
}

function nameOf(perspective: Visibility.Perspective): string {
    return perspective.kind === 'player' ? perspective.playerId : 'a spectator'
}

function seenBy(table: Table, perspective: Visibility.Perspective) {
    return FoodChainRuntime.visibility.state.project(table.state, perspective, {
        config: table.game.config
    })
}

function chainOf(table: Table, perspective: Visibility.Perspective, playerId: string) {
    const chain = seenBy(table, perspective).players.find((entry) => entry.playerId === playerId)
    assertExists(chain, `No chain ${playerId}`)
    return chain
}

function toldTo(table: Table, action: GameAction, perspective: Visibility.Perspective) {
    return FoodChainRuntime.visibility.actions.project(action, perspective, {
        config: table.game.config
    })
}

function newTable(config: GameConfig = {}) {
    const table = new Table(3, 11, undefined, config)
    return { table, random: new Prng({ seed: 5, invocations: 0 }) }
}

function withOneReserveChosen() {
    const { table, random } = newTable()
    table.playBotUntil(MachineState.ChoosingReserve, random)
    const chooser = table.active
    const [choice] = table.playBot(random)
    assert(isChooseReserve(choice), 'The chain chose its reserve card')
    assert(table.state.machineState === MachineState.ChoosingReserve, 'Others have yet to choose')
    return { table, random, chooser, choice }
}

function atWork(config: GameConfig = {}) {
    const { table, random } = newTable(config)
    table.playBotUntil(MachineState.Working, random)
    return { table, random }
}

function withOneStructureSettled() {
    const { table, random } = atWork()
    table.playBotUntil(MachineState.Restructuring, random, 2000)
    const settled = table.active
    const [submission] = table.playBot(random)
    assert(isSubmitStructure(submission), 'The chain settled its structure')
    assert(table.state.machineState === MachineState.Restructuring, 'Others have yet to settle')
    return { table, random, settled, submission }
}

// Rulebook, milestone "First to have $20": the chain may look at the bank reserve cards. The
// chain sells one burger that takes it past $20 at the first dinnertime.
function withReserveCardsLookedAt() {
    const { table, random } = atWork()
    const looker = table.active
    table.edit((state) => {
        for (const house of new Board(state).houses()) {
            state.demand[String(house.house)] = goods({ burger: 1 })
        }
        const chain = state.getPlayerState(looker)
        chain.goods = goods({ burger: 1 })
        chain.cash = CASH_FOR_RESERVE_PEEK - 1
    })
    while (table.state.machineState === MachineState.Working) {
        table.act(table.active, { type: ActionType.EndTurn })
    }
    const seen = table.state.players.find((player) => player.playerId === looker)?.reservesSeen
    assertExists(seen, 'The chain has looked at the reserve cards')
    return { table, random, looker, seen }
}

const POSITIONS = [
    { name: 'a reserve card chosen', reach: withOneReserveChosen },
    { name: 'a structure settled', reach: withOneStructureSettled },
    { name: 'the reserve cards looked at', reach: withReserveCardsLookedAt },
    { name: 'a chain at work', reach: atWork }
]

function ownAction(table: Table, random: Prng): GameAction {
    return botAction(table.hydrated, table.active, random, rulesOf(table.game.config))
}

function playedOnWhatIsShown(table: Table, action: GameAction) {
    assertExists(action.playerId, 'A chain acts')
    const perspective = playing(action.playerId)
    return engine.executeAction({
        game: table.startedGame,
        state: seenBy(table, perspective),
        action,
        perspective
    })
}

function playedByTheHost(table: Table, action: GameAction) {
    const result = engine.executeCanonicalAction({ game: table.game, state: table.state, action })
    table.state = result.updatedState
    return result.processedActions
}

function choicesOffered(table: Table): string[][] {
    return table.state.players.map(({ playerId }) =>
        engine.getValidActionTypesForPlayer(
            table.startedGame,
            seenBy(table, playing(playerId)),
            playerId,
            { perspective: playing(playerId) }
        )
    )
}

function hypothetical(
    table: Table,
    perspective: Visibility.Perspective,
    seed: number
): FoodChainGameState {
    return FoodChainRuntime.exploration.createFromProjectedState({
        game: table.game,
        state: seenBy(table, perspective),
        actions: table.processed.map((action) => toldTo(table, action, perspective)),
        perspective,
        random: new Prng({ seed, invocations: 0 }).random
    })
}

describe('what a player is shown', () => {
    it('keeps a chosen reserve card to its owner', () => {
        const { table, random, chooser } = withOneReserveChosen()
        const own = chainOf(table, playing(chooser), chooser).reserve
        expect(own).toBeDefined()
        expect(own).toBe(table.state.players.find((player) => player.playerId === chooser)?.reserve)
        for (const perspective of perspectivesOn(table)) {
            for (const { playerId } of table.state.players) {
                expect(
                    Object.hasOwn(chainOf(table, perspective, playerId), 'reserve'),
                    `${nameOf(perspective)} looking at ${playerId}`
                ).toBe(playerId === chooser && isChain(perspective, chooser))
            }
        }

        table.playBotUntil(MachineState.Working, random)
        for (const perspective of perspectivesOn(table)) {
            for (const { playerId, reserve } of table.state.players) {
                const shown = chainOf(table, perspective, playerId)
                const label = `${nameOf(perspective)} looking at ${playerId}`
                expect(Object.hasOwn(shown, 'reserve'), label).toBe(isChain(perspective, playerId))
                if (isChain(perspective, playerId)) expect(shown.reserve, label).toBe(reserve)
            }
        }
    })

    it('keeps a settled structure face down until all are opened', () => {
        const { table, random, settled } = withOneStructureSettled()
        const own = table.state.players.find((player) => player.playerId === settled)?.structure
        expect(own).toBeDefined()
        expect(chainOf(table, playing(settled), settled).structure).toEqual(own)
        for (const perspective of perspectivesOn(table)) {
            for (const { playerId } of table.state.players) {
                expect(
                    Object.hasOwn(chainOf(table, perspective, playerId), 'structure'),
                    `${nameOf(perspective)} looking at ${playerId}`
                ).toBe(playerId === settled && isChain(perspective, settled))
            }
        }

        table.playBotUntil(MachineState.Working, random)
        for (const player of table.state.players) expect(player.structure).toBeUndefined()
        for (const perspective of perspectivesOn(table)) {
            expect(
                seenBy(table, perspective).players.map((chain) => chain.working),
                nameOf(perspective)
            ).toEqual(table.state.players.map((player) => player.working))
        }
    })

    it('keeps the reserve cards a chain has looked at to that chain', () => {
        const { table, looker, seen } = withReserveCardsLookedAt()
        expect(seen.toSorted()).toEqual(
            table.state.players.flatMap((player) => player.reserve ?? []).toSorted()
        )
        expect(seen).toHaveLength(table.state.players.length)
        const dinner = table.processed.findLast((action) => action.type === ActionType.ServeDinner)
        expect(dinner?.revealsInfo).toBe(true)
        expect(chainOf(table, playing(looker), looker).reservesSeen).toEqual(seen)
        for (const perspective of perspectivesOn(table)) {
            for (const { playerId } of table.state.players) {
                const shown = chainOf(table, perspective, playerId)
                const label = `${nameOf(perspective)} looking at ${playerId}`
                expect(Object.hasOwn(shown, 'reservesSeen'), label).toBe(
                    playerId === looker && isChain(perspective, looker)
                )
                expect(Object.hasOwn(shown, 'reserve'), label).toBe(isChain(perspective, playerId))
            }
        }
    })
})

describe('what a player is told of an action', () => {
    it('names the reserve card chosen to the chooser alone', () => {
        const { table, chooser, choice } = withOneReserveChosen()
        for (const perspective of perspectivesOn(table)) {
            const told = toldTo(table, choice, perspective)
            expect(told).toMatchObject({ type: ActionType.ChooseReserve, playerId: chooser })
            expect(Object.hasOwn(told, 'amount'), nameOf(perspective)).toBe(
                isChain(perspective, chooser)
            )
        }
        expect(toldTo(table, choice, playing(chooser))).toMatchObject({ amount: choice.amount })
    })

    it('names the employees in a settled structure to their chain alone', () => {
        const { table, settled, submission } = withOneStructureSettled()
        for (const perspective of perspectivesOn(table)) {
            const told = toldTo(table, submission, perspective)
            expect(told).toMatchObject({ type: ActionType.SubmitStructure, playerId: settled })
            expect(Object.hasOwn(told, 'working'), nameOf(perspective)).toBe(
                isChain(perspective, settled)
            )
        }
        expect(toldTo(table, submission, playing(settled))).toMatchObject({
            working: submission.working
        })
    })

    it('tells everyone who was sent to work once the structures are opened', () => {
        const { table, random } = withOneStructureSettled()
        table.playBotUntil(MachineState.Working, random)
        const opened = table.processed.findLast(isOpenStructures)
        assertExists(opened?.metadata, 'The structures were opened')
        expect(opened.revealsInfo).toBe(true)
        for (const perspective of perspectivesOn(table)) {
            expect(toldTo(table, opened, perspective), nameOf(perspective)).toMatchObject({
                type: ActionType.OpenStructures,
                metadata: opened.metadata
            })
        }
    })
})

describe.each(POSITIONS)('the state a player is sent with $name', ({ reach }) => {
    it('hydrates as it was sent, for a spectator and for every chain', () => {
        const { table } = reach()
        for (const perspective of perspectivesOn(table)) {
            const view = seenBy(table, perspective)
            expect(FoodChainProjectedStateValidator.Check(view), nameOf(perspective)).toBe(true)
            expect(view).not.toHaveProperty('masterSeed')
            expect(view.protectedPrng).toEqual({ seed: 0, invocations: 0 })
            const hydrated = new HydratedFoodChainGameState(structuredClone(view))
            expect(hydrated.dehydrate(), nameOf(perspective)).toEqual(view)
            expect(
                FoodChainRuntime.hydrator.hydrateState(structuredClone(view)).dehydrate()
            ).toEqual(view)
        }
    })
})

describe('playing from what a player is shown', () => {
    it('offers a chain its choice until it has made it', () => {
        const reserves = withOneReserveChosen()
        expect(choicesOffered(reserves.table)).toEqual(
            reserves.table.state.players.map(({ playerId }) =>
                playerId === reserves.chooser ? [] : [ActionType.ChooseReserve]
            )
        )

        const structures = withOneStructureSettled()
        expect(choicesOffered(structures.table)).toEqual(
            structures.table.state.players.map(({ playerId }) =>
                playerId === structures.settled ? [] : [ActionType.SubmitStructure]
            )
        )
    })

    it.each([
        { name: 'chooses its reserve card', reach: withOneReserveChosen },
        { name: 'settles its structure', reach: withOneStructureSettled }
    ])(
        'runs on the player’s own device when a chain $name while another has yet to',
        ({ reach }) => {
            const { table, random } = reach()
            expect(table.state.activePlayerIds).toHaveLength(2)
            const action = ownAction(table, random)
            const perspective = playing(table.active)

            const local = playedOnWhatIsShown(table, action)
            const hosted = playedByTheHost(table, action)

            expect(local.processedActions.map((processed) => processed.type)).toEqual([action.type])
            expect(hosted.map((processed) => processed.type)).toEqual([action.type])
            expect(local.updatedState).toEqual(seenBy(table, perspective))
        }
    )

    // docs/hidden-information.md, "Local execution, delivery, and recovery": a protected read
    // discards the attempt and the client waits for the host. The cascade after the last choice
    // reads every chain's structure.
    it.each([
        { name: 'reserve card', reach: withOneReserveChosen },
        { name: 'structure', reach: withOneStructureSettled }
    ])('leaves the last $name to the host, which opens the structures', ({ reach }) => {
        const { table, random } = reach()
        playedByTheHost(table, ownAction(table, random))
        expect(table.state.activePlayerIds).toHaveLength(1)
        const action = ownAction(table, random)

        expect(() => playedOnWhatIsShown(table, action)).toThrow(
            Visibility.UnavailableProjectedValueError
        )

        const hosted = playedByTheHost(table, action)
        expect(hosted.map((processed) => processed.type)).toEqual([
            action.type,
            ActionType.OpenStructures
        ])
        expect(hosted.at(-1)?.revealsInfo).toBe(true)
        expect(table.state.machineState).toBe(MachineState.OrderOfBusiness)
    })

    it('runs a turn at work on the player’s own device', () => {
        const { table, random } = atWork()
        const action = ownAction(table, random)
        const perspective = playing(table.active)

        const local = playedOnWhatIsShown(table, action)
        const hosted = playedByTheHost(table, action)

        expect(local.processedActions.map((processed) => processed.type)).toEqual(
            hosted.map((processed) => processed.type)
        )
        expect(local.updatedState).toEqual(seenBy(table, perspective))
    })
})

describe('a hypothetical game started from what a spectator sees', () => {
    function explored(length: GameLength) {
        const { table } = atWork({ game: length })
        return hypothetical(table, SPECTATOR, 5)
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

describe.each(POSITIONS)(
    'a hypothetical game started from what anyone sees with $name',
    ({ reach }) => {
        it('is a complete game that keeps what the viewer knows', () => {
            const { table } = reach()
            const cards = reserveChoices(rulesOf(table.game.config))
            for (const perspective of perspectivesOn(table)) {
                const state = hypothetical(table, perspective, 7)
                const label = `explored by ${nameOf(perspective)}`

                expect(FoodChainGameStateValidator.Check(state), label).toBe(true)
                expect(hypothetical(table, perspective, 7), label).toEqual(state)
                for (const chain of state.players) {
                    const waiting = state.activePlayerIds.includes(chain.playerId)
                    const choosing = state.machineState === MachineState.ChoosingReserve && waiting
                    const settled = state.machineState === MachineState.Restructuring && !waiting
                    expect(chain.reserve === undefined, label).toBe(choosing)
                    if (!choosing) expect(cards, label).toContain(chain.reserve)
                    expect(chain.structure !== undefined, label).toBe(settled)
                }
                for (const real of table.state.players) {
                    if (!isChain(perspective, real.playerId)) continue
                    const own = state.players.find((chain) => chain.playerId === real.playerId)
                    expect(own?.reserve, label).toBe(real.reserve)
                    expect(own?.structure, label).toEqual(real.structure)
                }
            }
        })

        it('plays on to the end of the turn', () => {
            const { table, random } = reach()
            const source = table.state
            const history = table.processed
            const round = table.hydrated.round()
            for (const perspective of perspectivesOn(table)) {
                table.state = source
                table.processed = [...history]
                table.state = hypothetical(table, perspective, 7)

                if (table.state.machineState !== MachineState.Working) {
                    table.playBotUntil(MachineState.Working, random)
                }
                table.playBotUntil(MachineState.Restructuring, random, 2000)

                expect(table.hydrated.round(), nameOf(perspective)).toBeGreaterThan(round)
            }
        })
    }
)
