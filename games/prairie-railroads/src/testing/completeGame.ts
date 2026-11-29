import {
    ActionSource,
    GameEngine,
    assert,
    assertExists,
    type Game,
    type GameAction
} from '@tabletop/common'
import { GameEnd } from '../actions/finalPayoff.js'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import type { PrairieMap } from '../maps/prairieMap.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState, PrairieGameState } from '../model/gameState.js'
import { legalMoves } from './bot.js'
import { createGame } from './game.js'
import type { PlayerInput } from './table.js'

// A scripted player for whole games. It chooses among the legal moves the state handlers list,
// by rule and never by a map's ids, and plays its cards so the game ends the way it is asked to.
//
// Cards: the first seat in turn order plays from hand while the others draw while the Draw deck
// lasts. Aiming for the eighth Pay Dividends card, nobody plays one until the deck is empty, and
// then everyone plays them first, so all eight come out before anyone runs dry. Aiming to run
// out of cards, a Pay Dividends card is played only when it is the last kind in hand, so the
// first seat runs dry while the others still hold theirs.

// How far a bidder goes over the auction's minimum, and the cash they keep back.
const BID_RAISE = 12
const CASH_RESERVE = 10

const STEP_LIMIT = 5000

export type ScriptedTurn = {
    action: GameAction
    before: PrairieGameState
    after: PrairieGameState
    processed: GameAction[]
}

export type CompleteGame = {
    game: Game
    initial: PrairieGameState
    final: PrairieGameState
    turns: ScriptedTurn[]
}

type Policy = {
    end: GameEnd
    firstPlayerId: string
    // Kinds of move made so far, so a first chance at a rarer one is taken.
    taken: Set<string>
}

// The card kind other than Pay Dividends the player holds most of, Construct Track on a tie.
function mostHeldWork(state: HydratedPrairieGameState, playerId: string): CardKind | undefined {
    const hand = state.getPlayerState(playerId).hand
    const work = [CardKind.ConstructTrack, CardKind.OfferStock].filter((kind) => hand[kind] > 0)
    return work.reduce<CardKind | undefined>(
        (best, kind) => (best === undefined || hand[kind] > hand[best] ? kind : best),
        undefined
    )
}

function chooseCard(
    state: HydratedPrairieGameState,
    playerId: string,
    moves: PlayerInput[],
    policy: Policy
): PlayerInput {
    const draw = moves.find((move) => move.type === ActionType.DrawCard)
    const play = (kind: CardKind | undefined) =>
        moves.find((move) => move.type === ActionType.PlayCard && move.kind === kind)
    const deckLasts = draw !== undefined
    const playsFromHand = playerId === policy.firstPlayerId || !deckLasts
    if (!playsFromHand && draw) {
        return draw
    }
    const work = play(mostHeldWork(state, playerId))
    const dividends = play(CardKind.PayDividends)
    if (policy.end === GameEnd.EighthPayDividends && !deckLasts && dividends) {
        return dividends
    }
    // A hand of Pay Dividends cards alone draws while the deck lasts.
    return work ?? draw ?? required(dividends, 'card to play')
}

function required<T>(value: T | undefined, what: string): T {
    assertExists(value, `The scripted player found no ${what}`)
    return value
}

// What a build adds to its railroad's income, the gain of each segment counted on the board as
// it stands.
function buildGain(state: HydratedPrairieGameState, move: PlayerInput): number {
    const linkIds = move.linkIds
    if (!Array.isArray(linkIds)) {
        return 0
    }
    return linkIds.reduce<number>(
        (sum, linkId) => sum + (typeof linkId === 'string' ? state.buildIncomeGain(linkId) : 0),
        0
    )
}

function firstBest<T>(items: readonly T[], score: (item: T) => number): T {
    assert(items.length > 0, 'Nothing to choose from')
    return items.reduce((best, item) => (score(item) > score(best) ? item : best))
}

const westDistances = new Map<PrairieMap, Map<string, number>>()

// How many segments each city is from the nearest segment beside a Western Build box.
function westDistance(map: PrairieMap): Map<string, number> {
    const known = westDistances.get(map)
    if (known) {
        return known
    }
    const distances = new Map<string, number>()
    let frontier = map.westernBuildBoxes.flatMap((box) => map.link(box.linkId).ends)
    for (let hops = 0; frontier.length > 0; hops++) {
        const next: string[] = []
        for (const cityId of frontier.filter((id) => !distances.has(id))) {
            distances.set(cityId, hops)
            next.push(
                ...map.links
                    .filter((trackLink) => trackLink.ends.includes(cityId))
                    .map((trackLink) => map.otherEnd(trackLink, cityId))
            )
        }
        frontier = next
    }
    westDistances.set(map, distances)
    return distances
}

// How near a build takes its railroad to a Western Build box, as segments still to build.
function westGap(state: HydratedPrairieGameState, move: PlayerInput): number {
    const distances = westDistance(state.map)
    const linkIds = Array.isArray(move.linkIds) ? move.linkIds : []
    return Math.min(
        ...linkIds.flatMap((linkId) =>
            typeof linkId === 'string'
                ? state.map.link(linkId).ends.map((cityId) => distances.get(cityId) ?? Infinity)
                : []
        )
    )
}

// The first Western Build and the first double build open in the game are taken. Until the first
// Western Build, the build that comes nearest a Western Build box is taken, the most income
// first among equals, so some railroad reaches the west edge; after it, the build that adds the
// most income.
function chooseBuild(
    state: HydratedPrairieGameState,
    moves: PlayerInput[],
    policy: Policy
): PlayerInput {
    const western = moves.find((move) => move.type === ActionType.BuildWesternBuild)
    if (western && !policy.taken.has(ActionType.BuildWesternBuild)) {
        return western
    }
    const tracks = moves.filter((move) => move.type === ActionType.BuildTrack)
    const double = tracks.find((move) => Array.isArray(move.linkIds) && move.linkIds.length === 2)
    if (double && !policy.taken.has('DoubleBuild')) {
        return double
    }
    if (tracks.length === 0) {
        return moves[0]
    }
    if (!policy.taken.has(ActionType.BuildWesternBuild)) {
        const nearest = Math.min(...tracks.map((move) => westGap(state, move)))
        return firstBest(
            tracks.filter((move) => westGap(state, move) === nearest),
            (move) => buildGain(state, move)
        )
    }
    return firstBest(tracks, (move) => buildGain(state, move))
}

// The bidder raises to the smallest bid while it stays within a raise over the minimum and
// leaves them a reserve.
function chooseBid(
    state: HydratedPrairieGameState,
    playerId: string,
    moves: PlayerInput[]
): PlayerInput {
    const pass = required(
        moves.find((move) => move.type === ActionType.PassBid),
        'pass'
    )
    const smallest = state.smallestBid()
    const ceiling = Math.min(
        state.auctionMinimum() + BID_RAISE,
        state.getPlayerState(playerId).cash - CASH_RESERVE
    )
    const bid = moves.find((move) => move.type === ActionType.PlaceBid && move.amount === smallest)
    return bid && smallest <= ceiling ? bid : pass
}

// A personal Offer Stock puts up the player's own share the first time it may, then a share of
// the railroad with the most income.
function chooseOffer(
    state: HydratedPrairieGameState,
    moves: PlayerInput[],
    policy: Policy
): PlayerInput {
    const own = moves.find((move) => move.ownShare === true)
    if (own && !policy.taken.has('OwnShare')) {
        return own
    }
    const treasury = moves.filter((move) => move.ownShare !== true)
    return firstBest(treasury.length > 0 ? treasury : moves, (move) =>
        railroadIncome(state, move.railroadId)
    )
}

function railroadIncome(state: HydratedPrairieGameState, railroadId: unknown): number {
    const railroad = state.railroads.find((candidate) => candidate.id === railroadId)
    return railroad ? state.income(railroad.id) : 0
}

function shareCount(state: HydratedPrairieGameState, playerId: string, railroadId: unknown) {
    const railroad = state.railroads.find((candidate) => candidate.id === railroadId)
    return railroad ? state.sharesHeld(railroad.id, playerId) : 0
}

// The scripted player's move: one of the legal moves, chosen by the rules above.
export function scriptedMove(
    state: HydratedPrairieGameState,
    playerId: string,
    policy: Policy
): PlayerInput {
    const moves = legalMoves(state, playerId)
    assert(moves.length > 1, `${playerId} has a single answer in ${state.machineState}`)
    const types = new Set(moves.map((move) => move.type))
    if (types.has(ActionType.PlayCard) || types.has(ActionType.DrawCard)) {
        return chooseCard(state, playerId, moves, policy)
    }
    if (types.has(ActionType.PassBid)) {
        return chooseBid(state, playerId, moves)
    }
    if (types.has(ActionType.ChooseGrowth)) {
        return firstBest(moves, (move) =>
            typeof move.cityId === 'string'
                ? state.growthIncomeGains(move.cityId).reduce((sum, { gain }) => sum + gain, 0)
                : 0
        )
    }
    if (types.has(ActionType.DelegateBuild)) {
        // The railroad the player holds most of, so the build helps them.
        return firstBest(moves, (move) => shareCount(state, playerId, move.railroadId))
    }
    if (types.has(ActionType.OfferShare)) {
        return chooseOffer(state, moves, policy)
    }
    return chooseBuild(state, moves, policy)
}

// The kinds of move a policy counts as taken once made.
function takenKinds(input: PlayerInput): string[] {
    const kinds: string[] = [input.type]
    if (input.type === ActionType.BuildTrack && Array.isArray(input.linkIds)) {
        if (input.linkIds.length === 2) kinds.push('DoubleBuild')
    }
    if (input.type === ActionType.OfferShare && input.ownShare === true) {
        kinds.push('OwnShare')
    }
    return kinds
}

// The scripted player of one game, aiming at the given end: each call gives the next move of the
// state's first active player, remembering what it has taken so far.
export function scriptedPlayer(
    end: GameEnd,
    firstPlayerId: string
): (state: HydratedPrairieGameState) => { playerId: string; input: PlayerInput } {
    const policy: Policy = { end, firstPlayerId, taken: new Set() }
    return (state) => {
        const [playerId] = state.activePlayerIds
        assertExists(playerId, `No active player in ${state.machineState}`)
        const input = scriptedMove(state, playerId, policy)
        for (const kind of takenKinds(input)) policy.taken.add(kind)
        return { playerId, input }
    }
}

// A whole game for the player count from the master seed, played by the scripted player toward
// the given end through ordinary user actions only.
export function playCompleteGame({
    count,
    masterSeed,
    end
}: {
    count: number
    masterSeed: string
    end: GameEnd
}): CompleteGame {
    const engine = new GameEngine(PrairieRuntime)
    // The started game, which marks its information protected as the server's does.
    const { startedGame: game, initialState: initial } = engine.startGame(createGame(count), {
        masterSeed
    })
    const [firstPlayerId] = initial.turnManager.turnOrder
    assertExists(firstPlayerId, 'The game has a turn order')
    const player = scriptedPlayer(end, firstPlayerId)
    const turns: ScriptedTurn[] = []
    let state = initial
    for (let step = 0; state.result === undefined; step++) {
        assert(step < STEP_LIMIT, `The scripted game stalled in ${state.machineState}`)
        const { playerId, input } = player(PrairieRuntime.hydrator.hydrateState(state))
        const action: GameAction = {
            id: `scripted-${step}`,
            gameId: game.id,
            source: ActionSource.User,
            playerId,
            ...input
        }
        const result = engine.executeCanonicalAction({ game, state, action })
        turns.push({
            action,
            before: state,
            after: result.updatedState,
            processed: result.processedActions
        })
        state = result.updatedState
    }
    return { game, initial, final: state, turns }
}
