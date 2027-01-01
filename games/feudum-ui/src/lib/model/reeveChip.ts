import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { GuildTrackSpaces, type GuildId } from '@tabletop/feudum'
import {
    GuildAreaHeight,
    GuildAreaWidth,
    GuildAreas,
    GuildSizes,
    TableArea,
    westGuild,
    guildPoint,
    GuildScale
} from '$lib/utils/boardGeometry.js'
import { rankMarkerBox, rankReeveAt, rankReeveBox } from '$lib/utils/rankMarkers.js'
import type { BoardOffer } from './boardOffer.js'
import { crossBox, DeclinePress } from './chipPairs.js'
import { DeclineGap, DeclineRadius } from './chipSize.js'
import { reeveGuildOf, reeveSpaceNamed, type ReeveSpace } from './reeveSpot.js'
import { grownBy, holds, meets } from './boxes.js'

/** R-4.7 */
export const ReeveRing = GuildSizes.reeve * GuildScale + 10

/** R-4.7 */
export function reeveSpotAt(id: ReeveSpace): Point {
    const guild = reeveGuildOf(id)
    assertExists(guild, `${id} is a guild track space`)
    return guildPoint(guild, rankReeveAt(id))
}

export interface ReeveChipPlace extends Point {
    readonly cross: -1 | 1
}

/** Board units for one of the chip's own. */
export interface ReeveChipSize {
    readonly width: number
    readonly height: number
    readonly unit: number
}

const ChipGap = 4
const Clearance = 2
const Step = 2
const Reach = 160

function onBoard(box: BoundingBox): BoundingBox {
    return {
        x: box.x * GuildScale,
        y: box.y * GuildScale,
        width: box.width * GuildScale,
        height: box.height * GuildScale
    }
}

function moved(box: BoundingBox, guild: GuildId): BoundingBox {
    const at = GuildAreas[guild]
    return { ...box, x: box.x + at.x, y: box.y + at.y }
}

export function reeveChipBoxes(
    spot: Point,
    place: ReeveChipPlace,
    chip: ReeveChipSize
): BoundingBox[] {
    const x = spot.x + place.x
    const y = spot.y + place.y
    const cross = x + place.cross * (chip.width / 2 + (DeclineGap + DeclineRadius) * chip.unit)
    return [
        { x: x - chip.width / 2, y: y - chip.height / 2, width: chip.width, height: chip.height },
        crossBox(chip, { x: cross, y })
    ]
}

export function reeveChipReach(
    spot: Point,
    place: ReeveChipPlace,
    chip: ReeveChipSize
): Pick<BoundingBox, 'x' | 'width'> {
    const [box, cross] = reeveChipBoxes(spot, place, chip)
    const press = cross.x + cross.width / 2 + place.cross * DeclinePress.after * chip.unit
    const left = Math.min(box.x, cross.x, press)
    const right = Math.max(box.x + box.width, cross.x + cross.width, press)
    return { x: left, width: right - left }
}

export function reeveReachPast(
    board: Pick<BoundingBox, 'x' | 'width'>,
    inward: -1 | 1,
    reach: Pick<BoundingBox, 'x' | 'width'>
): number {
    return Math.max(
        0,
        inward === 1 ? reach.x + reach.width - board.x - board.width : board.x - reach.x
    )
}

/** R-4.7 */
export function reeveChipObstacles(id: ReeveSpace): BoundingBox[] {
    const guild = reeveGuildOf(id)
    assertExists(guild, `${id} is a guild track space`)
    const spot = reeveSpotAt(id)
    const ranks = GuildTrackSpaces.filter((space) => space.guild === guild)
    return [
        {
            x: spot.x - ReeveRing / 2,
            y: spot.y - ReeveRing / 2,
            width: ReeveRing,
            height: ReeveRing
        },
        ...ranks
            .flatMap((space) =>
                space.id === id
                    ? [rankMarkerBox(space.id)]
                    : [rankMarkerBox(space.id), rankReeveBox(space.id)]
            )
            .map((box) => moved(onBoard(box), guild))
    ]
}

/** A chip slid to the board's very edge stands on it: the error of its place in floating point. */
const EdgeHair = 0.01

const Places = new Map<string, ReeveChipPlace>()

/**
 * On a board drawn too small it reaches no farther than a board's width: an upright phone's view
 * holds both sides' boards, so it holds the board with them.
 */
export function reeveChipPlace(id: ReeveSpace, chip: ReeveChipSize): ReeveChipPlace {
    const key = `${id} ${chip.width} ${chip.height} ${chip.unit}`
    const known = Places.get(key)
    if (known) {
        return known
    }
    const guild = reeveGuildOf(id)
    assertExists(guild, `${id} is a guild track space`)
    const spot = reeveSpotAt(id)
    const obstacles = reeveChipObstacles(id)
    const inward: -1 | 1 = westGuild(guild) ? 1 : -1
    // The reeve stands on its marker's outer corner, so beside it toward the map is past the
    // marker.
    const marker = moved(onBoard(rankMarkerBox(id)), guild)
    const inner = inward === 1 ? marker.x + marker.width - spot.x : spot.x - marker.x
    const beside = inward * (Math.max(ReeveRing / 2, inner) + ChipGap + chip.width / 2)
    const steps = Array.from({ length: Reach / Step + 1 }, (_, index) => index * Step)
    const area = GuildAreas[guild]
    const crossRoom = (DeclineGap + 2 * DeclineRadius) * chip.unit
    const leftmost = area.x + chip.width / 2 - spot.x
    const rightmost = area.x + GuildAreaWidth - crossRoom - chip.width / 2 - spot.x
    const slid: Pick<ReeveChipPlace, 'x' | 'cross'> =
        rightmost >= leftmost
            ? { x: Math.min(Math.max(0, leftmost), rightmost), cross: 1 }
            : inward === 1
              ? { x: leftmost, cross: 1 }
              : { x: area.x + GuildAreaWidth - chip.width / 2 - spot.x, cross: -1 }
    const away = ReeveRing / 2 + ChipGap + chip.height / 2
    const candidates: ReeveChipPlace[] = [
        ...steps.flatMap((step) =>
            step === 0
                ? [{ x: beside, y: 0, cross: inward }]
                : [
                      { x: beside, y: step, cross: inward },
                      { x: beside, y: -step, cross: inward }
                  ]
        ),
        ...steps.map((step): ReeveChipPlace => ({ ...slid, y: away + step })),
        ...steps.map((step): ReeveChipPlace => ({ ...slid, y: -away - step }))
    ]
    const clearsIn = (on: BoundingBox) => (place: ReeveChipPlace) =>
        reeveChipBoxes(spot, place, chip).every(
            (box) =>
                holds(on, box, EdgeHair) &&
                !obstacles.some((obstacle) => meets(grownBy(box, Clearance), obstacle))
        )
    const board = { ...area, width: GuildAreaWidth, height: GuildAreaHeight }
    const nearBoard = (place: ReeveChipPlace) =>
        reeveReachPast(board, inward, reeveChipReach(spot, place, chip)) <=
        GuildAreaWidth + EdgeHair
    const place =
        candidates.find(clearsIn(board)) ??
        candidates.find((each) => clearsIn(TableArea)(each) && nearBoard(each)) ??
        candidates.find(clearsIn(TableArea)) ??
        candidates[0]
    Places.set(key, place)
    return place
}

/** R-4.7 */
export function reeveSpotsOf(offer: BoardOffer, guild: GuildId): ReeveSpace[] {
    return [...offer.targets.keys()].flatMap((target) => {
        const space = target.startsWith('reeve:') ? reeveSpaceNamed(target.slice(6)) : undefined
        return space && reeveGuildOf(space) === guild ? [space] : []
    })
}
