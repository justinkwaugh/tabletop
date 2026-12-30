import type { GameAction, Point } from '@tabletop/common'
import {
    GENRES,
    type HydratedCannesGameState,
    isCollectGoods,
    isMake,
    isReleaseMovies,
    isShowPreRelease,
    type Item,
    PRE_RELEASE_PROFIT,
    tileDefinition,
    type TileId
} from '@tabletop/cannes'
import { hexCenter } from '$lib/map/geometry.js'
import { shipSpot } from './boardChange.js'

export interface Puff {
    key: string
    at: Point
    item?: Item
    profit?: number
}

const GOODS_APART = 90
const MOVIES_APART = 102

function inRow(at: Point, apart: number, puffs: Omit<Puff, 'at'>[]): Puff[] {
    return puffs.map((puff, index) => ({
        ...puff,
        at: { x: at.x + (index - (puffs.length - 1) / 2) * apart, y: at.y }
    }))
}

export function puffsOf(state: HydratedCannesGameState, action: GameAction): Puff[] {
    const spotOf = (tileId: TileId): Point | undefined => {
        const placed = state.tiles.find((tile) => tile.tileId === tileId)
        return placed && hexCenter(placed.hex)
    }
    const from = (tileId: TileId, items: Item[]): Puff[] => {
        const at = spotOf(tileId)
        return at
            ? inRow(
                  at,
                  GOODS_APART,
                  items.map((item, index) => ({ key: `puff ${tileId} ${index}`, item }))
              )
            : []
    }
    if (isCollectGoods(action)) {
        return (action.metadata?.deliveries ?? []).flatMap(({ tileId, good, amount }) =>
            from(
                tileId,
                Array.from({ length: amount }, () => good)
            )
        )
    }
    if (isMake(action)) {
        const { recipe } = tileDefinition(action.tileId)
        return recipe ? from(action.tileId, [recipe.output]) : []
    }
    if (isReleaseMovies(action)) {
        const [cannes] = state.town().cannes
        const [west, east] = cannes.map(hexCenter)
        const movies = GENRES.flatMap((genre) =>
            Array.from({ length: action.movies[genre] }, () => genre)
        )
        return [
            ...inRow(
                { x: (west.x + east.x) / 2, y: west.y - 20 },
                MOVIES_APART,
                movies.map((item, index) => ({ key: `puff movie ${index}`, item }))
            ),
            {
                key: 'puff profit',
                at: { x: (west.x + east.x) / 2, y: west.y + 92 },
                profit: action.metadata?.profit
            }
        ]
    }
    if (isShowPreRelease(action)) {
        const at = shipSpot(state)
        return at ? [{ key: 'puff profit', at, profit: PRE_RELEASE_PROFIT }] : []
    }
    return []
}
