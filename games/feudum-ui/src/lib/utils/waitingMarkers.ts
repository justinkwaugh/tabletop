import type { BoundingBox, Point } from '@tabletop/common'
import type { GuildId } from '@tabletop/feudum'
import { guildPrinted, guildSlot } from './boardGeometry.js'
import { RankMarker, trackReadsDown } from './rankMarkers.js'
import { HexagonInner } from './woodShapes.js'

/** Against a rank's marker. */
export const WaitingScale = 2 / 3
/** Faded in its own paint: a fade on the piece would be an effect (docs/phone-rendering.md). */
export const WaitingFade = 0.85

/**
 * Measured on the print. The Alchemist's inventions begin right under its track, so there they
 * stand beside its foot.
 */
const WestWaiting: Record<'alchemist' | 'merchant' | 'farmer', readonly Point[]> = {
    alchemist: [
        { x: 121.5, y: 279 },
        { x: 149, y: 279 },
        { x: 121.5, y: 252.5 },
        { x: 149, y: 252.5 },
        { x: 176.5, y: 279 }
    ],
    merchant: [
        { x: 73.8, y: 307 },
        { x: 101.3, y: 307 },
        { x: 81.3, y: 336 },
        { x: 108.8, y: 336 },
        { x: 136.3, y: 336 }
    ],
    farmer: [
        { x: 74.3, y: 311 },
        { x: 101.8, y: 311 },
        { x: 82.3, y: 337.5 },
        { x: 109.8, y: 337.5 },
        { x: 121.5, y: 283 }
    ]
}

/** From the last printed place: up the board to the nearer pair, then across and up to the next. */
const East = { up: 34, across: 27.5, row: 26.5 } as const

/**
 * The east tracks run up into ground alike on all three boards, so one pattern stands past each.
 */
const PastTheLast: readonly Point[] = [
    { x: -17.5, y: -East.up },
    { x: -17.5 + East.across, y: -East.up },
    { x: -25.5, y: -East.up - East.row },
    { x: -25.5 + East.across, y: -East.up - East.row },
    { x: -25.5 - East.across, y: -East.up - East.row }
]

function printedWaitingAt(guild: GuildId, index: number): Point {
    if (guild === 'alchemist' || guild === 'merchant' || guild === 'farmer') {
        return WestWaiting[guild][index]
    }
    const last = guildSlot(`guild.${guild}.track.apprentice`)
    const past = PastTheLast[index]
    return { x: last.x + past.x, y: last.y + past.y }
}

/** On a board drawn without its print the track runs across the head, toward the guild's name. */
const DrawnWaiting: readonly Point[] = [
    { x: 242, y: 17 },
    { x: 242, y: 49.5 },
    { x: 217.5, y: 17 },
    { x: 217.5, y: 49.5 },
    { x: 193, y: 17 }
]

export function waitingMarkerAt(guild: GuildId, index: number): Point {
    return guildPrinted(guild) ? printedWaitingAt(guild, index) : DrawnWaiting[index]
}

export function waitingMarkerBox(guild: GuildId, index: number): BoundingBox {
    const { x, y } = waitingMarkerAt(guild, index)
    const { radius, depth } = RankMarker
    const [corners, sides] = [2 * radius, 2 * radius * HexagonInner]
    const [width, height] = trackReadsDown(guild, 0)
        ? [corners, sides + depth.down]
        : [sides, corners + depth.across]
    return {
        x: x - (width * WaitingScale) / 2,
        y: y - (height * WaitingScale) / 2,
        width: width * WaitingScale,
        height: height * WaitingScale
    }
}
