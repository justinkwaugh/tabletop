import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { Spaces, type SpaceId } from '../data/board.js'
import type { Landscape, LandscapeKind, TileId } from '../data/regionTiles.js'
import { ActionType } from '../definition/actions.js'
import { HydratedFeudumGameState } from '../model/gameState.js'
import { RankChange } from '../model/guildStatus.js'
import {
    collectLandscape,
    fillLandscape,
    landscapeKindOf,
    landscapeOf,
    LandscapeCollection,
    sulfurKeptAt
} from '../model/landscapes.js'
import { payGoods, paymentCover, type PaymentCover, type WildTileSpend } from '../model/payments.js'
import {
    ComponentCount,
    LandscapeKindSchema,
    SpaceIdSchema,
    SulfurToBarrelCount,
    TileIdSchema
} from '../model/stateSchemas.js'
import { barrelRoom, putSulfurInBarrel, reasonSulfurCountToBarrelRefused } from '../model/supply.js'
import {
    CardPlayFields,
    CardTileFields,
    cardTilesSpent,
    cardOf,
    playCard,
    reasonCardPlayRefused,
    reasonSpecialRefused,
    type CardPlayInput,
    type RepeatMode
} from './cardPlay.js'

export type TendLandscapeMetadata = Type.Static<typeof TendLandscapeMetadata>
export const TendLandscapeMetadata = Type.Object({
    landscape: LandscapeKindSchema,
    /** R-4.3.4, R-1.1-H1 */
    filled: ComponentCount,
    vp: Type.Integer({ minimum: 0 }),
    /** R-4.3.4 Absent: left where it lay. */
    collected: Type.Optional(LandscapeCollection),
    /** R-4.5.2 A marker gained can bring a seat's guild standing. */
    rankChanges: Type.Array(RankChange)
})

export type TendLandscape = Type.Static<typeof TendLandscape>
export const TendLandscape = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        CardPlayFields,
        CardTileFields,
        Type.Object({
            type: Type.Literal(ActionType.TendLandscape),
            playerId: Type.String(),
            tileId: TileIdSchema,
            spaceId: SpaceIdSchema,
            /** R-4.3.4 Collect at once, or leave the fill lying. */
            collect: Type.Boolean(),
            /** R-4.10.2 Of the sulfur a collected sulfur mine brings, how many go in the barrel. */
            sulfurToBarrel: Type.Optional(SulfurToBarrelCount),
            metadata: Type.Optional(TendLandscapeMetadata)
        })
    ])
)

export const TendLandscapeValidator = Compile(TendLandscape)

export function isTendLandscape(action?: GameAction): action is TendLandscape {
    return action?.type === ActionType.TendLandscape
}

function isOpenToTend(state: HydratedFeudumGameState, playerId: string, spaceId: SpaceId): boolean {
    const space = state.spaces[spaceId]
    return space.serf?.playerId === playerId && !space.landscape
}

export interface TendInput extends CardPlayInput {
    readonly tileId: TileId
    readonly spaceId: SpaceId
    readonly collect?: boolean
    readonly sulfurToBarrel?: number
}

/** R-3.9.3, R-3.4, R-4.10.2, R-4.3-H3 Judged once the tiles are spent: a tile spent isn't tended. */
export function reasonTendLandscapeRefused(
    table: HydratedFeudumGameState,
    playerId: string,
    input: TendInput
): string | undefined {
    const refusedPlay = reasonCardPlayRefused(table, playerId, 'improve', input, true)
    if (refusedPlay) {
        return refusedPlay
    }
    const state = cardTilesSpent(table, playerId, input)
    const refused = reasonSpecialRefused(state, playerId, 'improve')
    if (refused) {
        return refused
    }
    if (!state.getPlayerState(playerId).regionTiles.includes(input.tileId)) {
        return "You haven't collected that tile."
    }
    const space = state.spaces[input.spaceId]
    if (space.serf?.playerId !== playerId) {
        return "You aren't the serf there."
    }
    if (space.landscape) {
        return 'That location already has a landscape.'
    }
    if (!input.sulfurToBarrel) {
        return undefined
    }
    return reasonSulfurCountToBarrelRefused(
        state,
        playerId,
        input.collect ? tendLandscapePreview(state, input.tileId, input.spaceId).sulfurKept : 0,
        input.sulfurToBarrel
    )
}

export interface TendTileOffer {
    readonly tileId: TileId
    readonly landscape: LandscapeKind
    readonly resource: Landscape['resource']
}

export interface TendLandscapeOffers {
    readonly tiles: readonly TendTileOffer[]
    readonly spaceIds: readonly SpaceId[]
}

/** R-3.9.3, R-3.4 The seat's collected tiles, and the spaces one could go on; empty without a wood. */
export function tendLandscapeOffers(
    state: HydratedFeudumGameState,
    playerId: string
): TendLandscapeOffers {
    return reasonSpecialRefused(state, playerId, 'improve')
        ? { tiles: [], spaceIds: [] }
        : tendOffersOf(state, playerId)
}

export type TendLandscapeCover = TendLandscapeOffers & { readonly cover: PaymentCover }

/**
 * R-3.9.3, R-4.3-H3 Short of the wood, the tiles the play may carry for it. One tile is tended and
 * another spent, so it takes two.
 */
export function tendLandscapeCover(
    state: HydratedFeudumGameState,
    playerId: string
): TendLandscapeCover | undefined {
    const short = state.getPlayerState(playerId).goods.wood === 0
    const cover = paymentCover(state, playerId, 'wood')
    if (!short || !cover || cover.tileIds.length < 2) {
        return undefined
    }
    return { ...tendOffersOf(state, playerId), cover }
}

function tendOffersOf(state: HydratedFeudumGameState, playerId: string): TendLandscapeOffers {
    return {
        tiles: state.getPlayerState(playerId).regionTiles.map((tileId) => ({
            tileId,
            landscape: landscapeKindOf(state, tileId),
            resource: landscapeOf(state, tileId).resource
        })),
        spaceIds: Spaces.map(({ id }) => id).filter((id) => isOpenToTend(state, playerId, id))
    }
}

export interface TendLandscapePreview {
    readonly filled: number
    readonly collected: LandscapeCollection
    /** R-4.10.2 Of what a sulfur mine brings the seat, how many fit in its barrel. */
    readonly sulfurKept: number
    readonly sulfurToBarrel: number
}

/** R-4.3.4 The fill and the split if collected, run on a copy. */
export function tendLandscapePreview(
    state: HydratedFeudumGameState,
    tileId: TileId,
    spaceId: SpaceId
): TendLandscapePreview {
    const copy = new HydratedFeudumGameState(state.dehydrate())
    copy.spaces[spaceId].landscape = { tileId, amount: 0 }
    const filled = fillLandscape(copy, spaceId)
    const sulfurKept = sulfurKeptAt(copy, spaceId)
    return {
        filled,
        collected: collectLandscape(copy, spaceId),
        sulfurKept,
        sulfurToBarrel: Math.min(sulfurKept, barrelRoom(state, serfOf(state, spaceId)))
    }
}

/** R-3.9.3 Only a seat's own serf space is offered. */
function serfOf(state: HydratedFeudumGameState, spaceId: SpaceId): string {
    const serf = state.spaces[spaceId].serf
    assertExists(serf, `R-3.9.3 ${spaceId} has a serf`)
    return serf.playerId
}

export class HydratedTendLandscape
    extends HydratableAction<typeof TendLandscape>
    implements TendLandscape
{
    declare type: ActionType.TendLandscape
    declare playerId: string
    declare tileId: TileId
    declare spaceId: SpaceId
    declare collect: boolean
    declare sulfurToBarrel?: number
    declare metadata?: TendLandscapeMetadata
    declare asRepeat?: RepeatMode
    declare secondCard?: true
    declare wildTiles?: WildTileSpend[]

    constructor(data: TendLandscape) {
        super(data, TendLandscapeValidator)
    }

    /** R-3.9.3, R-4.3.4 */
    apply(state: HydratedFeudumGameState, _context?: MachineContext) {
        const reason = reasonTendLandscapeRefused(state, this.playerId, this)
        if (reason) {
            throw Error(reason)
        }
        playCard(state, this.playerId, 'improve', 'special', this, this.wildTiles)
        payGoods(state, this.playerId, { wood: 1 })

        const player = state.getPlayerState(this.playerId)
        player.regionTiles = player.regionTiles.filter((tileId) => tileId !== this.tileId)
        state.spaces[this.spaceId].landscape = { tileId: this.tileId, amount: 0 }

        const vp = HydratedTendLandscape.tendVp()
        player.score += vp
        const filled = fillLandscape(state, this.spaceId)
        const collected = this.collect ? collectLandscape(state, this.spaceId) : undefined
        if (this.sulfurToBarrel) {
            putSulfurInBarrel(state, this.playerId, this.sulfurToBarrel)
        }

        this.metadata = {
            landscape: landscapeKindOf(state, this.tileId),
            filled,
            vp,
            ...(collected ? { collected } : {}),
            rankChanges: state.recomputeRanks(this.playerId)
        }
    }

    /** R-3.9.3 */
    private static tendVp(): number {
        const { vp } = cardOf('improve').special
        assertExists(vp, 'R-3.9.3 Tend Landscape prints its vp')
        return vp
    }
}
