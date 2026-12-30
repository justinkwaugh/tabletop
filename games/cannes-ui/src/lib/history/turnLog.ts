import type { GameAction } from '@tabletop/common'
import {
    type Genre,
    isCollectGoods,
    isDrawTiles,
    isEndTurn,
    isLayTile,
    isMake,
    isMoveRod,
    isMoveShip,
    isPlaceCigar,
    isPlaceRod,
    isReleaseMovies,
    isShowPreRelease,
    isStoreTile,
    isTreatReviewer,
    ITEMS,
    countItems,
    type MovieCounts,
    type PreReleaseGood,
    type Side,
    type SomeStock,
    tileDefinition,
    type TileId
} from '@tabletop/cannes'

export interface LaidTileNote {
    tileId: TileId
    turns: Side
    stored: boolean
}

export type Deed =
    | { kind: 'laid'; tiles: LaidTileNote[] }
    | { kind: 'stored'; tileId: TileId }
    | { kind: 'ship'; ship: 'arrived' | 'left' }
    | { kind: 'rods'; placed: number; moved: number }
    | { kind: 'took'; goods: SomeStock }
    | { kind: 'made'; goods: SomeStock }
    | { kind: 'cigars'; count: number }
    | { kind: 'treated'; genre: Genre; count: number }
    | { kind: 'released'; movies: MovieCounts; profit: number }
    | { kind: 'showed'; good: PreReleaseGood }
    | { kind: 'sailed'; tileId: TileId; captainId?: string }
    | { kind: 'threw'; goods: SomeStock }

export interface TurnNote {
    id: string
    playerId?: string
    reshuffled: boolean
    deeds: Deed[]
}

const plus = (stock: SomeStock, more: SomeStock): SomeStock =>
    Object.fromEntries(
        ITEMS.flatMap((item) => {
            const count = (stock[item] ?? 0) + (more[item] ?? 0)
            return count > 0 ? [[item, count]] : []
        })
    )

function deedOf(action: GameAction): Deed[] {
    if (isLayTile(action)) {
        const { tileId, turns, metadata } = action
        const laid: Deed = {
            kind: 'laid',
            tiles: [{ tileId, turns, stored: metadata?.stored ?? false }]
        }
        return metadata?.ship ? [laid, { kind: 'ship', ship: metadata.ship }] : [laid]
    }
    if (isStoreTile(action)) return [{ kind: 'stored', tileId: action.tileId }]
    if (isPlaceRod(action)) return [{ kind: 'rods', placed: 1, moved: 0 }]
    if (isMoveRod(action)) return [{ kind: 'rods', placed: 0, moved: 1 }]
    if (isCollectGoods(action)) {
        const goods = (action.metadata?.deliveries ?? []).reduce<SomeStock>(
            (sum, { good, amount }) => plus(sum, { [good]: amount }),
            {}
        )
        return [{ kind: 'took', goods }]
    }
    if (isMake(action)) {
        const { recipe } = tileDefinition(action.tileId)
        return recipe ? [{ kind: 'made', goods: { [recipe.output]: 1 } }] : []
    }
    if (isPlaceCigar(action)) return [{ kind: 'cigars', count: 1 }]
    if (isTreatReviewer(action)) return [{ kind: 'treated', genre: action.genre, count: 1 }]
    if (isReleaseMovies(action)) {
        return [{ kind: 'released', movies: action.movies, profit: action.metadata?.profit ?? 0 }]
    }
    if (isShowPreRelease(action)) return [{ kind: 'showed', good: action.good }]
    if (isMoveShip(action)) {
        return [{ kind: 'sailed', tileId: action.tileId, captainId: action.playerId }]
    }
    if (isEndTurn(action) && countItems(action.discards) > 0) {
        return [{ kind: 'threw', goods: action.discards }]
    }
    return []
}

function joined(last: Deed | undefined, next: Deed): Deed | undefined {
    if (last?.kind === 'laid' && next.kind === 'laid') {
        return { ...last, tiles: [...last.tiles, ...next.tiles] }
    }
    if (last?.kind === 'rods' && next.kind === 'rods') {
        return { ...last, placed: last.placed + next.placed, moved: last.moved + next.moved }
    }
    if (last?.kind === 'took' && next.kind === 'took') {
        return { ...last, goods: plus(last.goods, next.goods) }
    }
    if (last?.kind === 'made' && next.kind === 'made') {
        return { ...last, goods: plus(last.goods, next.goods) }
    }
    if (last?.kind === 'cigars' && next.kind === 'cigars') {
        return { ...last, count: last.count + next.count }
    }
    if (last?.kind === 'treated' && next.kind === 'treated' && last.genre === next.genre) {
        return { ...last, count: last.count + next.count }
    }
    return undefined
}

export function deedsOf(actions: readonly GameAction[]): Deed[] {
    const deeds: Deed[] = []
    for (const next of actions.flatMap(deedOf)) {
        const both = joined(deeds.at(-1), next)
        if (both) deeds[deeds.length - 1] = both
        else deeds.push(next)
    }
    return deeds
}

export function turnLog(actions: readonly GameAction[], firstPlayerId: string): TurnNote[] {
    const turns: { note: TurnNote; actions: GameAction[] }[] = []
    const open = (id: string, playerId: string | undefined, reshuffled: boolean) =>
        turns.push({ note: { id, playerId, reshuffled, deeds: [] }, actions: [] })
    if (!isDrawTiles(actions.at(0))) open('first', firstPlayerId, false)
    for (const action of actions) {
        if (isDrawTiles(action)) {
            open(action.id, action.metadata?.playerId, action.metadata?.reshuffled ?? false)
        } else turns.at(-1)?.actions.push(action)
    }
    return turns.map(({ note, actions }) => ({ ...note, deeds: deedsOf(actions) }))
}
