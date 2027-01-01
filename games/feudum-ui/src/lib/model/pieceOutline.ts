import type { Good, VesselType } from '@tabletop/feudum'
import { assetUrl, goodAsset, shillingAsset, tileAsset, vesselAsset } from '$lib/art/assetMap.js'
import { GoodPaths, VesselPaths } from '$lib/utils/pieceShapes.js'
import {
    circleD,
    MarkerShape,
    PrintedGoods,
    PrintedVessels,
    rectD,
    SeatDiscRadius,
    SeatPieceLine
} from '$lib/utils/veilShapes.js'
import type { PlateCell } from './ownPlate.js'
import type { TileArt } from './tileName.js'

/** In its own view box. */
export function goodOutline(good: Good): string {
    return assetUrl(goodAsset(good)) ? PrintedGoods[good] : GoodPaths[good]
}

export function vesselOutline(vessel: VesselType): string {
    const { hull, part } = VesselPaths[vessel]
    return assetUrl(vesselAsset(vessel)) ? PrintedVessels[vessel] : `${hull} ${part}`
}

export function tileOutline(art: Pick<TileArt, 'epoch' | 'landscape'>): string {
    const printed = assetUrl(tileAsset(art)) !== undefined
    return rectD({ x: 0, y: 0, width: 64, height: 64 }, printed ? 3 : 8)
}

const PrintedCoinRadius = 12
export const DrawnCoinRadius = 9.5

function coinOutline(): string {
    const printed = assetUrl(shillingAsset(1)) !== undefined
    return circleD(12, 12, printed ? PrintedCoinRadius : DrawnCoinRadius)
}

export interface PieceOutline {
    readonly shape: string
    readonly box: { readonly width: number; readonly height: number }
    readonly line?: number
}

export function plateOutline(cell: PlateCell): PieceOutline {
    const square = { width: 24, height: 24 }
    switch (cell.kind) {
        case 'good':
            return { shape: goodOutline(cell.good), box: square }
        case 'shillings':
            return { shape: coinOutline(), box: square }
        case 'markers':
            return { shape: MarkerShape, box: square, line: SeatPieceLine }
        case 'discs':
            return { shape: circleD(12, 12, SeatDiscRadius), box: square, line: SeatPieceLine }
        case 'tile':
            return { shape: tileOutline(cell.art), box: { width: 64, height: 64 } }
        case 'vessel':
            return { shape: vesselOutline(cell.vessel), box: { width: 48, height: 32 } }
    }
}
