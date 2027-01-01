import type { PhoneHold } from './phoneLayout.svelte.js'

/** In px. */
export interface PictureSizes {
    readonly disc: number
    /** R-3.9-H1 */
    readonly pair: {
        readonly front: number
        readonly back: number
        readonly width: number
        readonly height: number
    }
    readonly tile: number
}

export const LinePictures: PictureSizes = {
    disc: 44,
    pair: { front: 44, back: 30, width: 58, height: 52 },
    tile: 44
}

const DeskPictures: PictureSizes = {
    disc: 60,
    pair: { front: 60, back: 42, width: 84, height: 72 },
    tile: 88
}

const ColumnPictures: Readonly<Record<'desk' | PhoneHold, PictureSizes>> = {
    desk: DeskPictures,
    upright: { ...DeskPictures, tile: 84 },
    sideways: { ...DeskPictures, tile: 78 }
}

const PhoneSmallPictures: PictureSizes = { ...LinePictures, disc: 54, tile: 54 }

const MostRows = 2

const MostUprightColumns = 3

/** R-3.11 */
export const DealtGoodSize = 34
export const DealtGap = 4
const DealtPlateSize = 42
const DealtGoodsAcross = 4

export function dealtAcross(count: number, hold?: PhoneHold): number {
    return hold === 'sideways'
        ? Math.min(count, Math.max(DealtGoodsAcross, Math.ceil(count / MostRows)))
        : Math.min(count, DealtGoodsAcross)
}

/** R-3.11.2 */
export const splitAcross = (hold?: PhoneHold): number => (hold === 'upright' ? 4 : 6)

export const SplitRowPadding = 13
const PopupRims = 4

export function splitHeight(goods: readonly number[], hold?: PhoneHold): number {
    const rows = goods.map((count) => {
        const lines = Math.ceil(count / splitAcross(hold))
        return lines * (DealtPlateSize + DealtGap) - DealtGap + SplitRowPadding
    })
    const lineBetween = rows.length - 1
    return rows.reduce((sum, height) => sum + height, PopupRims + lineBetween)
}

export interface PictureGrid {
    readonly columns: number
    readonly rows: number
    readonly sizes: PictureSizes
}

export function pictureGrid(columns: number, count: number, hold?: PhoneHold): PictureGrid {
    const across = Math.max(Math.min(columns, count), Math.ceil(count / MostRows))
    const rows = Math.ceil(count / across)
    const tight =
        (hold === 'sideways' && rows > 1) || (hold === 'upright' && across > MostUprightColumns)
    return {
        columns: across,
        rows,
        sizes: tight ? PhoneSmallPictures : ColumnPictures[hold ?? 'desk']
    }
}
