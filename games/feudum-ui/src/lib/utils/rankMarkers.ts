import type { BoundingBox, Point } from '@tabletop/common'
import { GuildTrackSpaces, type GuildId } from '@tabletop/feudum'
import { GuildSizes, guildPrinted, guildSlot, westGuild } from './boardGeometry.js'
import { HexagonInner } from './woodShapes.js'

export const RankMarker = {
    radius: GuildSizes.rank / 2,
    depth: { across: 6.4, down: 2.4 }
} as const

/** R-4.7 A wooden disc. */
export const ReevePiece = { radius: 8.8, depth: 2.4 } as const

/** Along its track a marker is a hexagon from side to side; across it, from corner to corner. */
const Along = 2 * RankMarker.radius * HexagonInner + RankMarker.depth.down
const Across = 2 * RankMarker.radius + RankMarker.depth.across

/** R-4.7 Along the track, and out to the board's nearer edge. */
const ReeveAside = { along: 8, out: 19 } as const

function guildOf(id: string): GuildId {
    const space = GuildTrackSpaces.find((each) => each.id === id)
    if (!space) {
        throw new Error(`No track space ${id}`)
    }
    return space.guild
}

/** The print's track runs down the board on its side; the drawn board's runs across it. */
function runsDown(guild: GuildId): boolean {
    return guildPrinted(guild)
}

export function trackReadsDown(guild: GuildId, turn: number): boolean {
    const onItsSide = Math.abs(Math.round(turn / 90)) % 2 === 1
    return runsDown(guild) !== onItsSide
}

export function rankMarkerAt(id: string): Point {
    return guildSlot(id)
}

export function rankMarkerBox(id: string): BoundingBox {
    const { x, y } = rankMarkerAt(id)
    const [width, height] = runsDown(guildOf(id)) ? [Across, Along] : [Along, Across]
    return { x: x - width / 2, y: y - height / 2, width, height }
}

/** As SVG's `rotate` turns it. */
function quarterTurned({ x, y }: Point, turn: number): Point {
    const quarters = ((Math.round(turn / 90) % 4) + 4) % 4
    return [
        { x, y },
        { x: -y, y: x },
        { x: -x, y: -y },
        { x: y, y: -x }
    ][quarters]
}

/** R-4.7 In its board's frame, its pieces turned by `turn`. */
export function rankReeveAt(id: string, turn = 0): Point {
    const guild = guildOf(id)
    const { x, y } = rankMarkerAt(id)
    const away = westGuild(guild) ? -1 : 1
    const aside = runsDown(guild)
        ? { x: away * ReeveAside.out, y: -ReeveAside.along }
        : { x: away * ReeveAside.along, y: -ReeveAside.out }
    if (Math.round(turn / 90) % 4 === 0) {
        return { x: x + aside.x, y: y + aside.y }
    }
    // The board stands turned against its pieces: as the reader sees it, up and to the right.
    const read = quarterTurned(aside, -turn)
    const back = quarterTurned({ x: Math.abs(read.x), y: -Math.abs(read.y) }, turn)
    return { x: x + back.x, y: y + back.y }
}

export function rankReeveBox(id: string, turn = 0): BoundingBox {
    const { x, y } = rankReeveAt(id, turn)
    const size = GuildSizes.reeve
    return { x: x - size / 2, y: y - size / 2, width: size, height: size }
}

export function reeveSide(guild: GuildId, turn: number): -1 | 1 {
    const upright = Math.abs(Math.round(turn / 90)) % 2 === 1
    return upright || !westGuild(guild) ? 1 : -1
}
