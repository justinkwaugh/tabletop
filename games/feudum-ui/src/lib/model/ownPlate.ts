import {
    type Good,
    Goods,
    type HydratedFeudumGameState,
    spaced,
    type TileId,
    type VesselType,
    VesselTypes
} from '@tabletop/feudum'
import type { DraftChoice } from './deciderDraft.svelte.js'
import type { GoodsAsked } from './goodsAsked.js'
import type { SulfurSplit } from './sulfurSplit.js'
import type { TilePays } from './tileCover.js'
import { tileArt, tileName, type TileArt } from './tileName.js'
import { NoPlateChanges, type PlateChanges } from './tradeOnPlate.js'

export type PlateCell = {
    readonly key: string
    readonly label: string
    readonly count: number
    readonly shown: string
    /**
     * The State's own number, whose width the plate keeps while a landing changes the one drawn, so
     * the view under it keeps its height.
     */
    readonly stands: string
    /** R-4.6.3 */
    readonly stagedAs?: string
    readonly dim: boolean
    /** R-4.3.1 A tile the State does not hold yet. */
    readonly joins?: 'coming' | 'landed'
    readonly choice?: DraftChoice
    /** R-4.4-H1 */
    readonly pays?: TilePays
} & (
    | { readonly kind: 'good'; readonly good: Good }
    | { readonly kind: 'shillings' | 'markers' | 'discs' }
    | { readonly kind: 'tile'; readonly tileId: TileId; readonly art: TileArt }
    | { readonly kind: 'vessel'; readonly vessel: VesselType }
)

/** R-4.3.1 */
export interface JoiningTile {
    readonly tileId: TileId
    readonly art: TileArt
    readonly place: number
    readonly coming: boolean
}

type PlateTile = Pick<Extract<PlateCell, { readonly kind: 'tile' }>, 'tileId' | 'art' | 'joins'>

/** R-4.3.3 */
export type PlateGood = DraftChoice & {
    readonly good: Good
    /** R-4.10.2 */
    readonly intoBarrel?: true
    /** R-4.3.3 */
    readonly feeds?: true
}

export interface OwnPlateView {
    readonly playerId: string
    readonly cells: readonly PlateCell[]
    readonly stands: readonly PlateCell[]
    readonly staged?: PlateChanges
    readonly goods?: readonly PlateGood[]
    /** R-4.3.3 */
    readonly goodsRoom?: GoodsAsked
    /** R-4.10.2 */
    readonly sulfurSplits?: readonly SulfurSplit[]
}

function counted(count: number, one: string, many: string = `${one}s`) {
    return {
        count,
        shown: String(count),
        stands: String(count),
        dim: count === 0,
        label: `${count} ${count === 1 ? one : many}`
    }
}

export function plateCellsOf(
    state: HydratedFeudumGameState,
    playerId: string,
    landed: ReadonlyMap<string, number> = new Map(),
    joining: readonly JoiningTile[] = [],
    staged: PlateChanges = NoPlateChanges,
    tagged: ReadonlySet<string> = new Set()
): PlateCell[] {
    const player = state.getPlayerState(playerId)
    const now = (key: string, held: number, one: string, many?: string) => ({
        ...counted(landed.get(key) ?? held + (staged.get(key) ?? 0), one, many),
        stands: String(held),
        ...(staged.has(key) ? { stagedAs: String(held + (staged.get(key) ?? 0)) } : {})
    })
    const held = player.regionTiles.map((tileId): PlateTile => ({
        tileId,
        art: tileArt(state, tileId)
    }))
    const tiles = joining
        .filter(({ tileId }) => !player.regionTiles.includes(tileId))
        .toSorted((one, other) => one.place - other.place)
        .reduce<readonly PlateTile[]>(
            (row, { place, coming, ...tile }) =>
                row.toSpliced(place, 0, { ...tile, joins: coming ? 'coming' : 'landed' }),
            held
        )
    return [
        ...Goods.map((good): PlateCell => ({
            key: `good:${good}`,
            kind: 'good',
            good,
            ...now(`good:${good}`, player.goods[good], good, good)
        })),
        {
            key: 'shillings',
            kind: 'shillings',
            ...now('shillings', player.shillings, 'shilling')
        },
        {
            key: 'markers',
            kind: 'markers',
            ...now('markers', player.influenceSupply, 'influence marker')
        },
        {
            key: 'discs',
            kind: 'discs',
            ...now('discs', state.freeDiscs(playerId), 'free disc')
        },
        ...tiles.map(({ tileId, art, joins }): PlateCell => ({
            key: `tile:${tileId}`,
            kind: 'tile',
            tileId,
            art,
            ...(joins ? { joins } : {}),
            count: 1,
            shown: '',
            stands: '',
            dim: false,
            label: `${tileName(tileId)} tile`
        })),
        ...VesselTypes.flatMap((vessel): PlateCell[] => {
            const key = `vessel:${vessel}`
            const cell = now(key, player.vessels[vessel], spaced(vessel), `${spaced(vessel)}s`)
            return cell.count > 0 || tagged.has(key)
                ? [{ key, kind: 'vessel', vessel, ...cell, dim: false }]
                : []
        })
    ]
}
