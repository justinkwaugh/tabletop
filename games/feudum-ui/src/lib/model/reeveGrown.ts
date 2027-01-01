import { assertExists, type Point, type RectangleDimensions } from '@tabletop/common'
import { GuildTrackSpaces, type GuildId } from '@tabletop/feudum'
import { GuildBox, GuildScale, uprightTurn } from '$lib/utils/boardGeometry.js'
import { rankMarkerBox, rankReeveBox } from '$lib/utils/rankMarkers.js'
import type { BoardChip, BoardOffer, BoardTarget, BoardTargetOffer } from './boardOffer.js'
import { chipLayout } from './chipLayout.js'
import { chipSizesAt, crossRoomOf, DeclineRadius, sized } from './chipSize.js'
import type { OwnChipRing } from './ownChips.js'
import { ReeveRing } from './reeveChip.js'
import { reeveGuildOf, type ReeveSpace } from './reeveSpot.js'
import { uprightBox } from './tradeTabs.js'

/** R-4.7 */
export interface ReeveBoard {
    readonly guild: GuildId
    readonly space: ReeveSpace
    readonly offer?: BoardTargetOffer
    readonly closing: boolean
}

export function askedGrown(offer: BoardOffer, target: BoardTarget): BoardOffer {
    const named = offer.targets.get(target)
    if (!named) {
        return offer
    }
    const { chip: _chip, declines: _declines, ...bare } = named
    return { ...offer, targets: new Map(offer.targets).set(target, { ...bare, grown: true }) }
}

export function askedNowhere(offer: BoardOffer, target: BoardTarget): BoardOffer {
    if (!offer.targets.has(target)) {
        return offer
    }
    const targets = new Map(offer.targets)
    targets.delete(target)
    return { ...offer, targets, dimsRest: false }
}

/**
 * Px on screen to one unit of what is drawn over the grown board, so a lit ring and its glow are as
 * thin as those round the board's own lit pieces.
 */
export const GrownScale = 0.5

/** In px. */
const LeastRing = 27
const UnderRing = 8
const OffMarkers = 2
const OffEdge = { most: 8, least: 4 } as const

export interface ReeveGrownPlaces extends OwnChipRing {
    readonly chipAt: Point
    readonly crossRight: number
    readonly sized: BoardChip
}

function guildOf(space: ReeveSpace): GuildId {
    const guild = reeveGuildOf(space)
    assertExists(guild, `${space} is a guild track space`)
    return guild
}

/** R-4.7 */
export function reeveStandOf(
    space: ReeveSpace,
    board: RectangleDimensions
): { readonly at: Point; readonly reeve: number } {
    const turn = uprightTurn(guildOf(space))
    const unit = board.height / GuildBox.width
    const { x, y, width, height } = uprightBox(rankReeveBox(space, -turn), turn)
    return { at: { x: (x + width / 2) * unit, y: (y + height / 2) * unit }, reeve: width * unit }
}

/**
 * In px. The ring is no larger than the reeve on a board too narrow for both, so its marker's
 * number shows whole.
 */
export function reeveGrownOf(
    space: ReeveSpace,
    board: RectangleDimensions,
    chip: BoardChip
): ReeveGrownPlaces {
    const guild = guildOf(space)
    const turn = uprightTurn(guild)
    const px = 1 / GrownScale
    const unit = (board.height * px) / GuildBox.width
    const width = board.width * px
    const { pressed } = chipSizesAt(GrownScale, true)
    const cross = crossRoomOf(pressed)
    const widest = width - cross - 2 * OffEdge.least * px
    const narrow = chipLayout(sized(chip, pressed)).width > widest
    const fitted = sized(chip, { ...pressed, widest })
    const drawn = chipLayout(fitted)

    const { at: spot, reeve } = reeveStandOf(space, board)
    const at = { x: spot.x * px, y: spot.y * px }
    const height = narrow ? reeve * px : Math.max((ReeveRing / GuildScale) * unit, LeastRing * px)
    const markersFoot = Math.max(
        ...GuildTrackSpaces.filter((each) => each.guild === guild).map(({ id }) => {
            const box = uprightBox(rankMarkerBox(id), turn)
            return (box.y + box.height) * unit
        })
    )
    const top = Math.max(
        at.y + height / 2 + UnderRing * px,
        at.y + pressed.press,
        markersFoot + OffMarkers * px
    )
    const whole = drawn.width + cross
    const edge = Math.min(OffEdge.most * px, (width - whole) / 2)
    const left = Math.max(edge, Math.min(at.x - drawn.width / 2, width - edge - whole))
    return {
        at,
        height,
        chipAt: { x: left + drawn.width / 2 - at.x, y: top + drawn.height / 2 - at.y },
        cross: 1,
        crossRight: width - (left + whole - DeclineRadius * pressed.unit),
        sized: fitted
    }
}
