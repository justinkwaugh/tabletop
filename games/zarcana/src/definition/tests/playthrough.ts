import {
    ActionSource,
    defaultGameConfig,
    GameEngine,
    type GameAction,
    type GameConfig,
    PlayerStatus,
    Prng,
    type StartingPositionAssignment
} from '@tabletop/common'
import { FACINGS } from '@tabletop/card-territory'
import { Definition } from '../definition.js'
import { ZarcanaRuntime } from '../runtime.js'
import { ZarcanaInfo } from '../info.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { drawsLeft } from '../../actions/drawCards.js'
import { HydratedActivateTerritory } from '../../actions/activateTerritory.js'
import { type ZarcanaProjectedState, HydratedZarcanaGameState } from '../../model/gameState.js'
import { legalUses } from '../../model/candidates.js'
import { revealsCards } from '../../model/uses.js'
import { sameSuit } from '../../model/cards.js'
import { Power } from '../../model/powers.js'

export const engine = new GameEngine(ZarcanaRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export function playerIdsFor(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `p${index + 1}`)
}

export function createGame(config: GameConfig = {}, playerIds: string[] = playerIdsFor(2)) {
    return ZarcanaRuntime.initializer.initializeGame(
        {
            id: 'zarcana-test',
            typeId: 'zarcana',
            ownerId: 'owner',
            seed: 5,
            config: { ...defaultGameConfig(ZarcanaInfo.configurator?.options ?? []), ...config },
            players: playerIds.map((id) => ({
                id,
                name: id,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

export type ZarcanaGame = ReturnType<typeof createGame>

export function startGame(
    game: ZarcanaGame,
    masterSeed = MASTER_SEED,
    startingPositions?: StartingPositionAssignment
) {
    const { startedGame, initialState } = engine.startGame(game, { masterSeed, startingPositions })
    return { game: startedGame, state: initialState }
}

// An action built from its fields: its own type is inferred, so extra fields are no error.
export function userAction<T extends GameAction>(action: T): T {
    return action
}

let counter = 0
export function actionBase(game: ZarcanaGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: ZarcanaGame, state: ZarcanaProjectedState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

export function hydrate(state: ZarcanaProjectedState): HydratedZarcanaGameState {
    return new HydratedZarcanaGameState(state)
}

// A random but purposeful player: it prefers using powers to drawing, and calls the end when it
// leads or, now and then, on a hunch.
export function chooseAction(
    game: ZarcanaGame,
    canonical: ZarcanaProjectedState,
    random: () => number
): GameAction | undefined {
    const state = hydrate(canonical)
    const playerId = state.activePlayerIds[0]
    if (playerId === undefined) return undefined
    const faction = state.factionOf(playerId)
    const base = { ...actionBase(game, playerId), factionId: faction.id }
    const pick = <T>(items: readonly T[]): T | undefined =>
        items[Math.floor(random() * items.length)]

    switch (state.machineState) {
        case MachineState.Bidding: {
            const cardId =
                state.mandatoryBids || random() < 0.7 ? pick(faction.knownHand()) : undefined
            return userAction({ ...base, type: ActionType.Bid, cardId })
        }
        case MachineState.PayingTribute: {
            const tribute = state.tribute
            if (tribute === undefined) return undefined
            const hand = [...faction.knownHand()]
            const cardIds = hand.slice(0, Math.min(tribute.count, hand.length))
            return userAction({ ...base, type: ActionType.PayTribute, cardIds, revealsInfo: true })
        }
        case MachineState.UsingPowers: {
            if (state.currentFrame()?.power === Power.Fool && state.drawableCount() > 0) {
                return userAction({ ...base, type: ActionType.TurnOverCard, revealsInfo: true })
            }
            const uses = [...take(legalUses(state), 40)]
            const use = pick(uses)
            const frame = state.currentFrame()
            const mayWaste = frame?.forced !== true || frame.used > 0
            if (use === undefined || (mayWaste && random() < 0.03)) {
                return userAction({ ...base, type: ActionType.SkipPower })
            }
            return userAction({
                ...base,
                type: ActionType.UsePower,
                use,
                ...(revealsCards(state, use) ? { revealsInfo: true } : {})
            })
        }
        case MachineState.ChoosingOption:
            return optionAction(state, base, random)
        // Drawing on, one card at a time, mostly to the most it may.
        case MachineState.Drawing:
            return drawsLeft(state, faction.id) > 0 && random() < 0.8
                ? userAction({ ...base, type: ActionType.DrawCards, revealsInfo: true })
                : userAction({ ...base, type: ActionType.EndTurn })
        default:
            return undefined
    }
}

function* take<T>(items: Iterable<T>, count: number): Generator<T> {
    let taken = 0
    for (const item of items) {
        if (taken >= count) return
        taken += 1
        yield item
    }
}

type Base = ReturnType<typeof actionBase> & { factionId: number }

function optionAction(
    state: HydratedZarcanaGameState,
    base: Base,
    random: () => number
): GameAction {
    const faction = state.turnFaction()
    const pick = <T>(items: readonly T[]): T | undefined =>
        items[Math.floor(random() * items.length)]
    const leading = state.factions.every(
        (other) => state.scoreOf(faction.id) >= state.scoreOf(other.id)
    )
    if (state.mayCallEnd() && (leading ? random() < 0.5 : random() < 0.05)) {
        return userAction({ ...base, type: ActionType.CallEnd })
    }
    const draw = () =>
        drawsLeft(state, faction.id) > 0
            ? userAction({ ...base, type: ActionType.DrawCards, revealsInfo: true })
            : userAction({ ...base, type: ActionType.Pass })
    if (!state.hasPyramids(faction.id)) {
        const territory = pick(state.board.territories)
        if (territory === undefined || random() < 0.1) return draw()
        return userAction({ ...base, type: ActionType.Start, x: territory.x, y: territory.y })
    }
    const roll = random()
    if (roll < 0.4) {
        const spaces = state.board.territories.filter((territory) =>
            HydratedActivateTerritory.canActivate(state, faction.id, territory)
        )
        const space = pick(spaces)
        if (space)
            return userAction({
                ...base,
                type: ActionType.ActivateTerritory,
                x: space.x,
                y: space.y
            })
    }
    if (roll < 0.75) {
        const cardId = pick(faction.knownHand())
        if (cardId !== undefined) return userAction({ ...base, type: ActionType.PlayCard, cardId })
    }
    if (roll < 0.8) {
        const hand = faction.knownHand()
        for (const [index, first] of hand.entries()) {
            const second = hand.slice(index + 1).find((other) => sameSuit(first, other))
            if (second !== undefined) {
                return userAction({
                    ...base,
                    type: ActionType.DiscardForWild,
                    cardIds: [first, second]
                })
            }
        }
    }
    if (roll < 0.88) {
        const piece = pick(state.board.piecesOf(faction.id))
        const facing = pick(FACINGS.filter((candidate) => candidate !== piece?.facing))
        if (piece && facing) {
            return userAction({
                ...base,
                type: ActionType.Reorient,
                facings: [{ pieceId: piece.id, facing }]
            })
        }
    }
    return draw()
}

// Plays a game out with the random player; returns the final state and the actions taken.
export function playOut(
    config: GameConfig,
    playerCount: number,
    seed: number,
    maxActions = 4000
): { state: ZarcanaProjectedState; actions: number } {
    const { game, state: initial } = startGame(createGame(config, playerIdsFor(playerCount)))
    const random = new Prng({ seed, invocations: 0 }).random
    let state = initial
    let actions = 0
    while (state.machineState !== MachineState.EndOfGame && actions < maxActions) {
        const action = chooseAction(game, state, random)
        if (action === undefined) throw Error(`Nobody can act in ${state.machineState}`)
        state = execute(game, state, action)
        actions += 1
    }
    return { state, actions }
}
