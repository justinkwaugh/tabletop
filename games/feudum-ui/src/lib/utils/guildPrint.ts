import type { BoundingBox } from '@tabletop/common'
import {
    Goods,
    ScrollSpaces,
    VesselTypes,
    type Good,
    type GuildFunctionName,
    type GuildId
} from '@tabletop/feudum'
import {
    guildPrinted,
    guildSlot,
    marketBinBox,
    scrollBox,
    vesselForSaleBox
} from './boardGeometry.js'

/** R-1.3, R-3.16.1 The pull is its journeyman's, the push its master's. */
export interface GuildFunctionBoxes {
    readonly medallion: BoundingBox
    readonly pull: BoundingBox
    readonly push: BoundingBox
}

export interface GuildPrint {
    readonly functions: GuildFunctionBoxes
    readonly pieces: ReadonlyMap<string, BoundingBox>
}

/** Measured on the supplied print, whose panels lie on their side (500 by 354). */
const PrintedFunctions: Record<GuildId, GuildFunctionBoxes> = {
    alchemist: {
        medallion: { x: 428, y: 128, width: 62, height: 80 },
        push: { x: 2, y: 28, width: 34, height: 128 },
        pull: { x: 2, y: 200, width: 34, height: 105 }
    },
    merchant: {
        medallion: { x: 428, y: 128, width: 55, height: 88 },
        push: { x: 2, y: 14, width: 34, height: 140 },
        pull: { x: 2, y: 205, width: 34, height: 135 }
    },
    farmer: {
        medallion: { x: 422, y: 128, width: 62, height: 88 },
        push: { x: 2, y: 14, width: 34, height: 140 },
        pull: { x: 2, y: 205, width: 34, height: 135 }
    },
    knight: {
        medallion: { x: 8, y: 122, width: 70, height: 96 },
        pull: { x: 463, y: 14, width: 36, height: 118 },
        push: { x: 463, y: 206, width: 36, height: 134 }
    },
    noble: {
        medallion: { x: 4, y: 128, width: 58, height: 86 },
        pull: { x: 466, y: 24, width: 34, height: 112 },
        push: { x: 466, y: 200, width: 34, height: 138 }
    },
    monk: {
        medallion: { x: 18, y: 135, width: 54, height: 88 },
        pull: { x: 464, y: 24, width: 36, height: 112 },
        push: { x: 464, y: 200, width: 36, height: 130 }
    }
}

const DrawnFunctions: GuildFunctionBoxes = {
    medallion: { x: 14, y: 8, width: 60, height: 60 },
    pull: { x: 86, y: 6, width: 76, height: 56 },
    push: { x: 166, y: 6, width: 76, height: 56 }
}

/** R-4.6.3 */
function tradePieces(guild: GuildId): ReadonlyMap<string, BoundingBox> {
    switch (guild) {
        case 'merchant':
            return new Map(Goods.map((good) => [`bin:${good}`, marketBinBox(good)]))
        case 'alchemist':
            return new Map(
                VesselTypes.map((vessel) => [`vessel:${vessel}`, vesselForSaleBox(vessel)])
            )
        case 'noble':
            return new Map(ScrollSpaces.map(({ id }) => [`scroll:${id}`, scrollBox(id)]))
        default:
            return new Map()
    }
}

export function guildPrint(guild: GuildId): GuildPrint {
    return {
        functions: guildPrinted(guild) ? PrintedFunctions[guild] : DrawnFunctions,
        pieces: tradePieces(guild)
    }
}

/** R-3.16.1 */
export function functionStrip(guild: GuildId, fn: Exclude<GuildFunctionName, 'trade'>) {
    return guildPrint(guild).functions[fn]
}

export function tradeMedallion(guild: GuildId): BoundingBox {
    return guildPrint(guild).functions.medallion
}

/** R-4.6.3 One good's cell of its bin. */
const MarketSpot = 42

/** R-4.6.3 `good:<market space>`, `vessel:<kind>`, `scroll:<scroll space>`. */
export function tradeSpotBox(guild: GuildId, id: string): BoundingBox {
    const [kind, place = ''] = id.split(/:(.*)/)
    if (guild === 'merchant' && kind === 'good') {
        const { x, y } = guildSlot(place)
        return {
            x: x - MarketSpot / 2,
            y: y - MarketSpot / 2,
            width: MarketSpot,
            height: MarketSpot
        }
    }
    const box = guildPrint(guild).pieces.get(id)
    if (!box) {
        throw new Error(`No trade piece ${id} on the ${guild} board`)
    }
    return box
}

/** R-4.6.1 The boards whose grid a push counts by rows or by columns. */
export type CountedGuild = Extract<GuildId, 'merchant' | 'noble'>

/**
 * R-4.6.1 Each room runs down the print's height, so the pair laid in it reads across the upright
 * board.
 */
export function countChipsRoom(guild: CountedGuild): BoundingBox {
    if (guild === 'merchant') {
        return guildPrinted('merchant')
            ? { x: 352, y: 30, width: 60, height: 300 }
            : { x: 6, y: 84, width: 40, height: 256 }
    }
    return guildPrinted('noble')
        ? { x: 320, y: 24, width: 58, height: 306 }
        : { x: 2, y: 84, width: 38, height: 262 }
}

/** R-4.10.2 */
const WineChip = 36
const WineGap = 4
/** R-4.10.2 Beyond the end of a bin of its own. */
const WineBins: readonly Good[] = ['sulfur', 'iron', 'wood']

/**
 * R-4.10.2 The barrel's and the supply's, for the staged sulfur at `index`, bought from `spaceId`.
 */
export function wineChipBoxes(index: number, spaceId: string): readonly [BoundingBox, BoundingBox] {
    const square = (x: number, y: number): BoundingBox => ({
        x,
        y,
        width: WineChip,
        height: WineChip
    })
    if (!guildPrinted('merchant')) {
        const { x, y } = guildSlot(spaceId)
        const top = y - WineChip / 2
        return [square(x - WineChip / 2, top), square(x + WineChip / 2 + WineGap, top)]
    }
    const bin = marketBinBox(WineBins[index] ?? 'sulfur')
    const left = bin.x + bin.width / 2 - WineChip / 2
    return [
        square(left, bin.y - WineGap - WineChip),
        square(left, bin.y - 2 * (WineGap + WineChip))
    ]
}
