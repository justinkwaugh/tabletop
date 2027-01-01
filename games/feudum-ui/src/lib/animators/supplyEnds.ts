import { assertExists, type GameAction, type Point } from '@tabletop/common'
import {
    isFeast,
    isGuildAction,
    isMigrate,
    isMove,
    isNourish,
    isNourishPawns,
    isTax,
    KnightMonsterIcons,
    Landscapes,
    Spaces,
    type Good,
    type GuildId,
    type HydratedFeudumGameState,
    type Landscape,
    type PawnNumber,
    type SpaceId
} from '@tabletop/feudum'
import { taxScrollOf } from '$lib/model/taxScroll.js'
import {
    GoodSize,
    GuildBox,
    guildSlot,
    LandscapeSize,
    PawnSize,
    RoutePaths,
    routePointAt,
    spaceGeometry,
    SupplyToken,
    vesselForSale,
    guildPoint
} from '$lib/utils/boardGeometry.js'
import { placedPieces, waysOf } from './boardPlan.js'
import type { FlightEnd } from './flightPlan.js'

interface SupplyChange {
    readonly from: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    /** R-4.10.1 The pawns whose meals flew as they were pressed. */
    readonly fedAhead?: readonly PawnNumber[]
}

const OverTheTable: FlightEnd = { kind: 'table', size: SupplyToken }

function firstSeen(...of: readonly FlightEnd[]): FlightEnd {
    return { kind: 'seen', of: [...of, OverTheTable] }
}

function onBoard(point: Point, size: number = GoodSize): FlightEnd {
    return { kind: 'board', point, size }
}

function playedBy(state: HydratedFeudumGameState, playerId: string): FlightEnd[] {
    const card = state.getPlayerState(playerId).played.at(-1)
    return card ? [{ kind: 'played', playerId, card: card.replayedKind ?? card.kind }] : []
}

function actorOf({ from, to, action }: SupplyChange): string | undefined {
    return (
        action?.playerId ??
        to.players.find(
            ({ playerId, played }) => played.length !== from.getPlayerState(playerId).played.length
        )?.playerId
    )
}

function playedCard(change: SupplyChange): FlightEnd[] {
    const actor = actorOf(change)
    if (actor === undefined) {
        return []
    }
    const now = playedBy(change.to, actor)
    return now.length > 0 ? now : playedBy(change.from, actor)
}

function namedSpace(action: GameAction): SpaceId | undefined {
    if (isMigrate(action)) {
        return action.onto === 'off' ? undefined : action.onto.spaceId
    }
    return Spaces.find(({ id }) => 'spaceId' in action && action.spaceId === id)?.id
}

/** R-4.6.3 */
function guildPiece(action: GameAction): Point | undefined {
    if (!isGuildAction(action) && !isFeast(action)) {
        return undefined
    }
    const { guildId, params, metadata } = action
    const at = (guild: GuildId, slot: string) => guildPoint(guild, guildSlot(slot))
    const details = metadata && 'details' in metadata ? metadata.details : undefined
    const bought = details?.kind === 'merchant-trade' ? details.bought.at(0) : undefined
    if (bought) {
        return at('merchant', bought.spaceId)
    }
    if (params.vesselType) {
        return guildPoint('alchemist', vesselForSale(params.vesselType))
    }
    const icon = KnightMonsterIcons.find(({ monster }) => monster === params.monster)
    if (icon) {
        return at('knight', icon.id)
    }
    const scroll = guildId === 'noble' ? params.scrollSpaces?.at(0) : undefined
    return scroll
        ? at('noble', scroll)
        : guildPoint(guildId, { x: GuildBox.width / 2, y: GuildBox.height / 2 })
}

function namedPlace(action: GameAction | undefined): FlightEnd[] {
    if (!action) {
        return []
    }
    const point = guildPiece(action)
    const space = namedSpace(action)
    return [
        ...(point ? [onBoard(point)] : []),
        ...(space ? [onBoard(spaceGeometry(space).centre)] : [])
    ]
}

/** R-3.12.1 */
function taxCoins(change: SupplyChange, card: readonly FlightEnd[]): FlightEnd[] {
    const { from, action } = change
    if (!isTax(action)) {
        return []
    }
    const { places } = taxScrollOf(from, action.playerId, 0)
    return places.flatMap(({ spaceId, shillings }) => {
        const line = firstSeen(
            { kind: 'tax', spaceId },
            onBoard(spaceGeometry(spaceId).centre),
            ...card
        )
        return Array.from({ length: shillings }, () => line)
    })
}

function pawnAt(state: HydratedFeudumGameState, playerId: string, n: number): FlightEnd[] {
    const piece = `pawn:${playerId}:${n}`
    const placed = placedPieces(state).get(piece)
    return placed ? [{ kind: 'board', point: placed.point, size: PawnSize, piece }] : []
}

/** R-4.2.3 */
export function crossingEnd(routeId: string): FlightEnd {
    const route = [...RoutePaths].find(([id]) => id === routeId)?.[1]
    assertExists(route, `R-4.2.3 The board draws ${routeId}`)
    return onBoard(routePointAt(route, 0.5))
}

/** R-4.2.3 */
function fareCoins({ action }: SupplyChange): FlightEnd[] {
    if (!isMove(action)) {
        return []
    }
    return waysOf(action).flatMap(({ routeId, fare }) =>
        Array.from({ length: fare }, () => crossingEnd(routeId))
    )
}

/** R-3.12.2 */
function knightPawns({ from, action }: SupplyChange): FlightEnd[] {
    if (!isTax(action)) {
        return []
    }
    return from
        .getPlayerState(action.playerId)
        .pawns.filter(({ character, spaceId }) => character === 'knight' && spaceId)
        .flatMap(({ n }) => pawnAt(from, action.playerId, n))
}

export function mealEnds(
    state: HydratedFeudumGameState,
    playerId: string,
    pawns: readonly PawnNumber[]
): FlightEnd[] {
    return pawns.flatMap((n) => pawnAt(state, playerId, n).map((pawn) => firstSeen(pawn)))
}

/** R-4.10.1, R-4.10.2 */
function fedPawns({ from, action, fedAhead = [] }: SupplyChange): MealEnds {
    const fed = isNourishPawns(action)
        ? (action.metadata?.fed ?? [])
        : isNourish(action) && action.metadata
          ? [
                {
                    playerId: action.playerId,
                    foodFed: action.metadata.foodFed.filter((n) => !fedAhead.includes(n)),
                    wineFed: action.wineFed.filter((n) => !fedAhead.includes(n))
                }
            ]
          : []
    return {
        food: fed.flatMap(({ playerId, foodFed }) => mealEnds(from, playerId, foodFed)),
        sulfur: fed.flatMap(({ playerId, wineFed }) => mealEnds(from, playerId, wineFed))
    }
}

function landscapeAmount(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    resource: Landscape['resource']
): number {
    const { landscape } = state.spaces[spaceId]
    const kind = landscape && state.tileLandscapes[landscape.tileId]
    const holds = Landscapes.some((each) => each.kind === kind && each.resource === resource)
    return landscape && holds ? landscape.amount : 0
}

/** R-4.3.4 A landscape's own piece is never drawn. */
export function landscapeChanges(
    { from, to }: SupplyChange,
    resource: Landscape['resource']
): { readonly end: FlightEnd; readonly change: number }[] {
    return Spaces.flatMap(({ id }) => {
        const change = landscapeAmount(to, id, resource) - landscapeAmount(from, id, resource)
        return change === 0
            ? []
            : [{ end: onBoard(spaceGeometry(id).landscape, LandscapeSize), change }]
    })
}

interface MealEnds {
    readonly food: readonly FlightEnd[]
    readonly sulfur: readonly FlightEnd[]
}

export interface SupplyEnds {
    readonly place: FlightEnd
    readonly card: FlightEnd
    readonly coin: (index: number) => FlightEnd
    readonly marker: FlightEnd
    /** R-4.10.1 No pawn drinks but as pawns are fed. */
    readonly meal: (good: keyof MealEnds, index: number) => FlightEnd | undefined
    /** R-1.4.8 */
    readonly chosen: (good: Good) => FlightEnd
}

export function supplyEndsOf(change: SupplyChange): SupplyEnds {
    const card = playedCard(change)
    const place = firstSeen(...namedPlace(change.action), ...card)
    const coins = [...taxCoins(change, card), ...fareCoins(change)]
    const fed = fedPawns(change)
    const targets = landscapeChanges(change, 'targets').filter(({ change: by }) => by < 0)
    const granters = [...targets.map(({ end }) => end), ...knightPawns(change)]
    return {
        place,
        card: firstSeen(...card),
        coin: (index) => coins[index] ?? place,
        marker: granters.length > 0 ? firstSeen(...granters, ...card) : place,
        meal: (good, index) => fed[good][index] ?? (good === 'food' ? place : undefined),
        chosen: (good) => firstSeen({ kind: 'goods-card', good })
    }
}
