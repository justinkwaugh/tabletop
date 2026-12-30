import {
    ActionSource,
    GameEngine,
    type GameAction,
    type GameConfig,
    PlayerStatus,
    Prng,
    type StartingPositionAssignment
} from '@tabletop/common'
import { neighbours, PyramidSize, resized, spaceOf } from '@tabletop/card-territory'
import { Definition } from '../definition.js'
import { ZarkCityRuntime } from '../runtime.js'
import { MachineState } from '../states.js'
import { ActionType } from '../actions.js'
import { biddable } from '../../actions/bid.js'
import { drawsChange, paysFor } from '../../actions/attack.js'
import { HydratedFly } from '../../actions/fly.js'
import { isPowerSet, STOCK } from '../../model/board.js'
import { attackPoints, isAce, isNumberCard } from '../../model/cards.js'
import { HydratedZarkCityGameState, type ZarkCityProjectedState } from '../../model/gameState.js'

export const engine = new GameEngine(ZarkCityRuntime)

export const MASTER_SEED = '0123456789abcdef0123456789abcdef'

export function playerIdsFor(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `p${index + 1}`)
}

export function createGame(config: GameConfig = {}, playerIds: string[] = playerIdsFor(2)) {
    return ZarkCityRuntime.initializer.initializeGame(
        {
            id: 'zark-city-test',
            typeId: 'zark-city',
            ownerId: 'owner',
            seed: 5,
            config,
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

export type ZarkCityGame = ReturnType<typeof createGame>

export function startGame(
    game: ZarkCityGame,
    masterSeed = MASTER_SEED,
    startingPositions?: StartingPositionAssignment
) {
    const { startedGame, initialState } = engine.startGame(game, { masterSeed, startingPositions })
    return { game: startedGame, state: initialState }
}

export function userAction<T extends GameAction>(action: T): T {
    return action
}

let counter = 0
export function actionBase(game: ZarkCityGame, playerId: string) {
    counter += 1
    return { id: `a${counter}`, gameId: game.id, source: ActionSource.User, playerId }
}

export function execute(game: ZarkCityGame, state: ZarkCityProjectedState, action: GameAction) {
    return engine.executeCanonicalAction({ game, state, action }).updatedState
}

export function hydrate(state: ZarkCityProjectedState): HydratedZarkCityGameState {
    return new HydratedZarkCityGameState(state)
}

// A random player that builds towards blocks and attacks when it can pay.
export function chooseAction(
    game: ZarkCityGame,
    canonical: ZarkCityProjectedState,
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
        case MachineState.Bidding:
            return userAction({ ...base, type: ActionType.Bid, cardId: pick(biddable(faction)) })
        case MachineState.PlacingStarters: {
            const space = pick(state.board.wastelands())
            return userAction({ ...base, type: ActionType.PlaceStarter, ...space })
        }
        case MachineState.Drawing:
            return userAction({ ...base, type: ActionType.DrawCard, revealsInfo: true })
        case MachineState.Discarding: {
            const cardIds = faction.knownHand().slice(0, state.excess(faction.id))
            return userAction({ ...base, type: ActionType.Discard, cardIds })
        }
        case MachineState.ChoosingOption:
            return (
                optionAction(state, base, random) ??
                userAction({ ...base, type: ActionType.DrawMore, revealsInfo: true })
            )
        default:
            return undefined
    }
}

type Base = ReturnType<typeof actionBase> & { factionId: number }

function optionAction(
    state: HydratedZarkCityGameState,
    base: Base,
    random: () => number
): GameAction | undefined {
    const faction = state.turnFaction()
    const pick = <T>(items: readonly T[]): T | undefined =>
        items[Math.floor(random() * items.length)]
    const hand = faction.knownHand()
    const numbers = hand.filter(isNumberCard)
    const own = state.board.piecesOf(faction.id)
    if (own.length === 0) {
        const cardId = pick(numbers)
        const space = pick(state.board.wastelands())
        if (cardId === undefined || space === undefined) return undefined
        return userAction({ ...base, type: ActionType.Hatch, cardId, ...space })
    }
    const winning = winningMove(state, base) ?? plannedMove(state, base, random)
    if (winning) return winning
    const roll = random()
    if (roll < 0.35) {
        const setup = settingUpBuild(state, base)
        if (setup) return setup
    }
    if (roll < 0.3) {
        for (const victim of state.board.pyramids) {
            if (STOCK.factionOf(victim.id) === faction.id) continue
            const near = [spaceOf(victim), ...neighbours(victim)]
            if (!near.some((space) => state.board.occupies(faction.id, space))) continue
            const spend = hand.filter((cardId) => attackPoints(cardId) > 0)
            const pips = STOCK.sizeOf(victim.id)
            for (const cardIds of [
                ...spend.map((cardId) => [cardId]),
                spend.slice(0, 2),
                spend.slice(0, 3)
            ]) {
                if (!paysFor(cardIds, pips)) continue
                const size = PyramidSize.Small
                const convert =
                    random() < 0.5 && state.board.freePiece(faction.id, size) !== undefined
                return userAction({
                    ...base,
                    type: ActionType.Attack,
                    pieceId: victim.id,
                    cardIds,
                    ...(convert ? { convertTo: size } : {}),
                    ...(drawsChange(cardIds, victim.id) ? { revealsInfo: true } : {})
                })
            }
        }
    }
    if (roll < 0.55) {
        const cardId = pick(numbers)
        const space = pick(state.board.buildSpaces(faction.id))
        if (cardId !== undefined && space)
            return userAction({ ...base, type: ActionType.Build, cardId, ...space })
    }
    if (roll < 0.7) {
        const piece = pick(own)
        const to = pick(
            neighbours(piece ?? { x: 0, y: 0 }).filter((space) => state.board.territoryAt(space))
        )
        if (piece && to)
            return userAction({ ...base, type: ActionType.Move, pieceId: piece.id, ...to })
    }
    if (roll < 0.8) {
        const space = pick(
            state.board.territories.filter((t) => state.board.occupies(faction.id, t))
        )
        if (space && state.board.freePiece(faction.id, PyramidSize.Small) !== undefined) {
            return userAction({ ...base, type: ActionType.Spawn, x: space.x, y: space.y })
        }
    }
    if (roll < 0.88) {
        const piece = pick(own)
        const size = piece && resized(STOCK.sizeOf(piece.id), 1)
        if (piece && size && state.board.freePiece(faction.id, size) !== undefined) {
            return userAction({ ...base, type: ActionType.Grow, pieceId: piece.id })
        }
    }
    if (roll < 0.93) {
        const aceId = hand.find(isAce)
        const from = pick(
            state.board.territories.filter((t) => state.board.occupies(faction.id, t))
        )
        const to = pick(state.board.wastelands())
        if (aceId !== undefined && from && to) {
            const fly = userAction({
                ...base,
                type: ActionType.Fly as const,
                aceId,
                from: spaceOf(from),
                to
            })
            if (new HydratedFly(fly).isValid(state)) return fly
        }
    }
    return undefined
}

// A move or spawn that leaves the colour alone on a power block.
function winningMove(state: HydratedZarkCityGameState, base: Base): GameAction | undefined {
    const faction = state.turnFaction()
    for (const piece of state.board.piecesOf(faction.id)) {
        for (const to of neighbours(piece)) {
            if (!state.board.territoryAt(to)) continue
            const trial = new HydratedZarkCityGameState(state.dehydrate())
            const moved = trial.board.requirePyramid(piece.id)
            moved.x = to.x
            moved.y = to.y
            if (trial.board.powerBlocks(faction.id).length > 0) {
                return userAction({ ...base, type: ActionType.Move, pieceId: piece.id, ...to })
            }
        }
    }
    return undefined
}

// A step towards a power set: a spare pyramid spawned beside a card of it, then moved on.
function plannedMove(
    state: HydratedZarkCityGameState,
    base: Base,
    random: () => number
): GameAction | undefined {
    const faction = state.turnFaction()
    const sets = state.board.powerSets()
    const set = sets[Math.floor(random() * sets.length)]
    if (set === undefined || random() < 0.3) return undefined
    for (const target of set) {
        if (state.board.controls(faction.id, target)) continue
        if (state.board.countAt(target) > 0) continue
        for (const from of neighbours(target)) {
            if (!state.board.territoryAt(from)) continue
            const own = state.board
                .pyramidsAt(from)
                .filter((piece) => STOCK.factionOf(piece.id) === faction.id)
            const [piece] = own
            if (piece === undefined) continue
            if (own.length > 1 || !set.some((space) => space.x === from.x && space.y === from.y)) {
                return userAction({ ...base, type: ActionType.Move, pieceId: piece.id, ...target })
            }
            if (state.board.freePiece(faction.id, PyramidSize.Small) !== undefined) {
                return userAction({ ...base, type: ActionType.Spawn, x: from.x, y: from.y })
            }
        }
    }
    return undefined
}

// A number card built beside two cards that would make a power set with it.
function settingUpBuild(state: HydratedZarkCityGameState, base: Base): GameAction | undefined {
    const faction = state.turnFaction()
    for (const cardId of faction.knownHand().filter(isNumberCard)) {
        for (const space of state.board.buildSpaces(faction.id)) {
            const trial = new HydratedZarkCityGameState(state.dehydrate())
            trial.board.addTerritory({ x: space.x, y: space.y, cardId })
            const near = trial.board.territories.filter(
                (territory) =>
                    Math.abs(territory.x - space.x) + Math.abs(territory.y - space.y) <= 2
            )
            const sets = near.some((a) =>
                near.some(
                    (b) =>
                        a !== b &&
                        a.cardId !== cardId &&
                        b.cardId !== cardId &&
                        isPowerSet([a.cardId, b.cardId, cardId])
                )
            )
            if (sets) return userAction({ ...base, type: ActionType.Build, cardId, ...space })
        }
    }
    return undefined
}

export function playOut(
    playerCount: number,
    seed: number,
    maxActions = 6000
): { state: ZarkCityProjectedState; actions: number } {
    const { game, state: initial } = startGame(createGame({}, playerIdsFor(playerCount)))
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
