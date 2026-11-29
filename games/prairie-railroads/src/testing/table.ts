import {
    ActionSource,
    GameEngine,
    Prng,
    assert,
    assertExists,
    latestPlayerUndoTarget,
    type Game,
    type GameAction
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { PRAIRIE_MAP } from '../maps/maps.js'
import type { PrairieMap } from '../maps/prairieMap.js'
import type { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState, PrairieProjectedState } from '../model/gameState.js'
import { MASTER_SEED, createGame, runtimeOn } from './game.js'

export type PlayerInput = { type: ActionType } & Record<string, unknown>

// A game run through the engine, one canonical action at a time, on the game's board unless the
// spec names another.
export class Table {
    readonly game: Game
    state: PrairieProjectedState
    readonly history: GameAction[] = []
    private step = 0
    private readonly runtime: ReturnType<typeof runtimeOn>
    private readonly engine: GameEngine<PrairieProjectedState, HydratedPrairieGameState>

    constructor(
        count = 4,
        {
            masterSeed = MASTER_SEED,
            map = PRAIRIE_MAP
        }: { masterSeed?: string; map?: PrairieMap } = {}
    ) {
        this.runtime = runtimeOn(map)
        this.engine = new GameEngine(this.runtime)
        this.game = createGame(count)
        this.state = this.engine.startGame(this.game, { masterSeed }).initialState
    }

    get hydrated(): HydratedPrairieGameState {
        return this.runtime.hydrator.hydrateState(structuredClone(this.state))
    }

    get activePlayerId(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, `No active player in ${this.state.machineState}`)
        return playerId
    }

    get turnPlayerId(): string {
        return this.hydrated.turnPlayerId()
    }

    // Returns the action and every system action it set off, in order.
    play(input: PlayerInput, playerId = this.activePlayerId): GameAction[] {
        const action: GameAction = {
            id: `test-${this.step++}`,
            gameId: this.game.id,
            source: ActionSource.User,
            playerId,
            ...input
        }
        const result = this.engine.executeCanonicalAction({
            game: this.game,
            state: this.state,
            action
        })
        this.state = result.updatedState
        this.history.push(...result.processedActions)
        return result.processedActions
    }

    canUndo(playerId: string): boolean {
        return latestPlayerUndoTarget(this.history, playerId) !== undefined
    }

    validActions(playerId: string): string[] {
        return this.engine.getValidActionTypesForPlayer(this.game, this.state, playerId)
    }

    edit(change: (state: HydratedPrairieGameState) => void) {
        const state = this.hydrated
        change(state)
        this.state = state.dehydrate()
    }
}

// Every initial share goes unbid to its opener, unless a buyer is named for it: then that
// player bids $1 and the others pass. Each owner builds the first free segment open to it.
export function passInitialOffering(
    table: Table,
    buyers: Partial<Record<RailroadId, string>> = {}
) {
    while (
        table.state.machineState === MachineState.Bidding ||
        table.state.machineState === MachineState.FreeBuild
    ) {
        const due = table.state.freeBuild
        const auction = table.state.auction
        if (due) {
            const [linkId] = table.hydrated.freeFirstLinks(due.railroadId)
            table.play({
                type: ActionType.BuildTrack,
                railroadId: due.railroadId,
                linkIds: [linkId]
            })
        } else if (
            auction &&
            buyers[auction.railroadId] === table.activePlayerId &&
            auction.bidding.highBid === undefined
        ) {
            table.play({ type: ActionType.PlaceBid, amount: 1 })
        } else {
            table.play({ type: ActionType.PassBid })
        }
    }
}

// A game at its first turn: every initial share went free to the starting player, so every
// treasury is empty and the starting player takes the first turn.
export function atFirstTurn(count = 4, map = PRAIRIE_MAP): Table {
    const table = new Table(count, { map })
    passInitialOffering(table)
    return table
}

// The turn player plays a Construct Track of their own, or draws one, and its growth is rolled.
export function constructTrack(table: Table, { drawn = false } = {}): GameAction[] {
    if (!drawn) {
        return table.play({ type: ActionType.PlayCard, kind: CardKind.ConstructTrack })
    }
    table.edit((state) => putOnTop(state, CardKind.ConstructTrack))
    return table.play({ type: ActionType.DrawCard })
}

// Moves a card of the kind to the top of the Draw deck, keeping the deck's contents.
export function putOnTop(state: HydratedPrairieGameState, kind: CardKind) {
    const items = state.drawDeck.items
    const index = items.lastIndexOf(kind)
    assert(index >= 0, `No ${kind} left in the Draw deck`)
    const top = items.length - 1
    ;[items[index], items[top]] = [items[top], items[index]]
}

// The next two dice from the protected stream, tens then units, without consuming them.
export function nextRoll(state: HydratedPrairieGameState): [number, number] {
    assertExists(state.protectedPrng, 'Growth dice come from the protected stream')
    const prng = new Prng(structuredClone(state.protectedPrng))
    return [prng.dieRoll(6), prng.dieRoll(6)]
}

// Moves the protected stream on until its next two dice make the roll.
export function fixNextRoll(state: HydratedPrairieGameState, roll: number) {
    const cursor = state.protectedPrng
    assertExists(cursor, 'Growth dice come from the protected stream')
    for (let skipped = 0; skipped < 5000; skipped++) {
        const [tens, units] = nextRoll(state)
        if (tens * 10 + units === roll) {
            return
        }
        cursor.invocations += 1
    }
    throw new Error(`The protected stream never rolls ${roll}`)
}

export function emptyDrawDeck(state: HydratedPrairieGameState) {
    state.drawDeck.items = []
    state.drawDeck.remaining = 0
}
