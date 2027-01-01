import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import type { GuildId, HydratedFeudumGameState } from '@tabletop/feudum'
import { GuildAreaWidth, GuildBox, GuildLens } from '$lib/utils/boardGeometry.js'
import { BesideBoardRoom, BesideCard, ChipPress } from '$lib/utils/handLayout.js'
import { guildStandingsOf, starsSaid } from './guildStandings.js'
import { footOf } from './boxes.js'

export const PairGrowth = 2.6
export const ReadMargin = 8
/** Its height and its gap, in px. */
export const ReadChipRoom = 36
export const ChipDrop = 4
const ChipHeight = 26
export const TabHeight = 26
const ChipRise = 12
const CardGap = 12
export const PickMargin = 4
export const SidewaysRoom = { head: 2, foot: 32, side: 2 } as const
export const FeastHead = 28
/** Half the 44 px press of the chip on the played card's foot. */
const FootPress = 22
/** How tall an upright board stands for its width. */
const Tall = GuildBox.width / GuildBox.height

export function chipShiftOf({
    board,
    drop,
    width,
    zoomRow,
    left = -Infinity,
    right = Infinity
}: {
    board: BoundingBox
    drop: number
    width: number
    zoomRow?: BoundingBox
    left?: number
    right?: number
}): number {
    const top = footOf(board) + drop
    const overRow = zoomRow && top + ChipHeight > zoomRow.y && top < footOf(zoomRow)
    const least = overRow ? Math.max(left, zoomRow.x + zoomRow.width + PickMargin) : left
    const at = board.x + (board.width - width) / 2
    return Math.max(least, Math.min(at, right - width)) - at
}

export interface GuildReadBox {
    readonly slot: BoundingBox
    readonly board: BoundingBox
}

export interface GuildGrownBox {
    readonly read: GuildReadBox
    /** In px; negative, the chip stands on the board. */
    readonly chipDrop: number
    readonly card?: BoundingBox
}

export function besideAt(view: RectangleDimensions, card: RectangleDimensions): BoundingBox {
    return { x: view.width - PickMargin - card.width, y: SidewaysRoom.head, ...card }
}

/** In px. */
const NarrowerAtMost = 40

export const cardsLap = (one: number, all: number, boardBeside: (width: number) => number) =>
    boardBeside(all) < boardBeside(one) - NarrowerAtMost

/** In px. */
const BoardGap = 3
/** In px: how a sum came to be rounded. */
const Rounding = 0.01

export function cardOffBoards(
    card: BoundingBox,
    boards: readonly BoundingBox[],
    foot: number,
    chipOnFoot: boolean
): BoundingBox {
    const { side, head, foot: under } = chipOnFoot ? BesideBoardRoom : BesideCard
    const tall = card.height - head - under
    const whole = { left: 0, right: card.width, top: 0, bottom: card.height }
    const face = { left: side, right: card.width - side, top: head, bottom: head + tall }
    const chipAt = head + (chipOnFoot ? tall : tall / 2)
    const chip = {
        left: chipOnFoot ? side : card.width - side,
        right: chipOnFoot ? card.width - side : card.width,
        top: chipAt - ChipPress / 2,
        bottom: chipAt + ChipPress / 2
    }
    const lowest = Math.max(card.height, chip.bottom)
    const leastDown = (parts: readonly (typeof whole)[], boxes: readonly BoundingBox[]) => {
        const meets = (y: number) =>
            parts.some(({ left, right, top, bottom }) =>
                boxes.some(
                    (box) =>
                        box.x < card.x + right &&
                        box.x + box.width > card.x + left &&
                        box.y < y + bottom + BoardGap - Rounding &&
                        box.y + box.height > y + top - BoardGap + Rounding
                )
            )
        return [
            card.y,
            ...boxes.flatMap((box) => parts.map(({ top }) => box.y + box.height + BoardGap - top))
        ]
            .filter((y) => y >= card.y && y + lowest <= foot)
            .toSorted((a, b) => a - b)
            .find((y) => !meets(y))
    }
    const middles = boards.map(({ x, y, width, height }) => ({
        x: x + width / 2,
        y: y + height / 2,
        width: 0,
        height: 0
    }))
    const y = leastDown([whole], boards) ?? leastDown([face, chip], middles)
    return y === undefined ? card : { ...card, y }
}

function isSideways(view: RectangleDimensions, phone: boolean): boolean {
    return phone && view.width > view.height
}

export function uprightFootOf({ played, foot }: { played?: BoundingBox; foot: number }): number {
    return played ? played.y + played.height - FootPress : foot
}

export function guildGrownOf({
    slot,
    map,
    view,
    phone,
    sideways = isSideways(view, phone),
    foot = view.height,
    zoomRow,
    played,
    card,
    beside: deskCard,
    above = 0
}: {
    slot: BoundingBox
    map: BoundingBox
    view: RectangleDimensions
    phone: boolean
    sideways?: boolean
    foot?: number
    zoomRow?: BoundingBox
    played?: BoundingBox
    card?: RectangleDimensions
    beside?: BoundingBox
    /** In px. */
    above?: number
}): GuildGrownBox {
    const boxOf = (x: number, y: number, long: number) => ({
        slot,
        board: { x, y, width: long / Tall, height: long }
    })
    if (sideways) {
        const { side } = SidewaysRoom
        const head = SidewaysRoom.head + above
        const beside = card && besideAt(view, card)
        // Each small board's ⌕ stands in its outer corner, so a picked board may pass its inner
        // side.
        const left = card
            ? Math.max(0, map.x - slot.width * (1 - GuildLens.most / GuildAreaWidth)) + PickMargin
            : side
        const right = beside ? beside.x : played ? played.x - CardGap : view.width - ReadMargin
        const placedOver = (under: number) => {
            const long = Math.max(0, Math.min(under - head, Math.max(0, right - left) * Tall))
            const across = long / Tall
            return boxOf(
                Math.max(left, Math.min((view.width - across) / 2, right - across)),
                head,
                long
            )
        }
        const whole = placedOver((card ? view.height : foot) - SidewaysRoom.foot)
        const overRow = card && zoomRow && whole.board.x < zoomRow.x + zoomRow.width + PickMargin
        return {
            read: overRow
                ? placedOver(Math.min(footOf(whole.board), zoomRow.y - PickMargin))
                : whole,
            chipDrop: ChipDrop,
            ...(beside ? { card: beside } : {})
        }
    }
    const widest = Math.max(0, view.width - 2 * ReadMargin) * Tall
    const centred = (long: number) => (view.width - long / Tall) / 2
    if (phone) {
        const chipAt = uprightFootOf({ foot, ...(played ? { played } : {}) }) - ChipHeight
        const head = ReadMargin + above
        const long = Math.min(widest, Math.max(0, chipAt + ChipRise - head))
        return {
            read: boxOf(centred(long), head, long),
            chipDrop: played ? Math.min(ChipDrop, chipAt - head - long) : -ChipRise
        }
    }
    const room = Math.max(0, view.height - 2 * ReadMargin - ReadChipRoom)
    const overRow =
        zoomRow !== undefined &&
        centred(Math.min(widest, room)) < zoomRow.x + zoomRow.width + ReadMargin
    const tallest = overRow ? Math.min(room, Math.max(0, zoomRow.y - 2 * ReadMargin)) : room
    const placedIn = (across: number) => {
        const long = Math.min(across, tallest)
        return boxOf(centred(long), ReadMargin + (tallest - long) / 2, long)
    }
    const whole = placedIn(widest)
    const narrow = deskCard && overCard(whole.board, deskCard)
    return {
        read: narrow ? placedIn(Math.min(widest, shortOf(view, deskCard) * Tall)) : whole,
        chipDrop: ChipDrop,
        ...(deskCard ? { card: deskCard } : {})
    }
}

const overCard = (board: BoundingBox, card: BoundingBox) =>
    board.x + board.width + CardGap > card.x && footOf(board) + ReadChipRoom > card.y

const shortOf = (view: RectangleDimensions, card: BoundingBox) =>
    Math.max(0, 2 * (card.x - CardGap) - view.width)

export interface ReadSeat {
    readonly playerId: string
    readonly stars: number
    /** R-4.5.3 */
    readonly faded: boolean
    readonly label: string
}

export function readChipOf(
    state: HydratedFeudumGameState,
    guild: GuildId,
    nameOf: (playerId: string) => string
): ReadSeat[] {
    const row = guildStandingsOf(state, nameOf).find((each) => each.guild === guild)
    if (!row) {
        return []
    }
    const placed = row.places.flatMap(({ rank, holder }) =>
        holder
            ? [
                  {
                      playerId: holder.playerId,
                      stars: holder.stars,
                      faded: false,
                      label: `${holder.name}, ${starsSaid(holder.stars)}, ${rank}`
                  }
              ]
            : []
    )
    const others = row.others.map(({ playerId, stars, label }) => ({
        playerId,
        stars,
        faded: true,
        label
    }))
    return [...placed, ...others]
}

export const PairGap = 12
/** Leaves 4 px between their two gold rims. */
export const PhonePairGap = 10
/** In px: on a smaller board a lit pile's count, as tall as its piece, is under 10 px. */
const StackedLeast = 132

export interface GuildPairBox {
    readonly boards: readonly [GuildReadBox, GuildReadBox]
    readonly card?: BoundingBox
}

export function guildPairPlaceOf({
    slots,
    picked,
    map,
    view,
    phone,
    sideways = isSideways(view, phone),
    foot = view.height,
    zoomRow,
    played,
    card,
    beside: deskCard
}: {
    slots: readonly [BoundingBox, BoundingBox]
    picked: 0 | 1
    map: BoundingBox
    view: RectangleDimensions
    phone: boolean
    sideways?: boolean
    foot?: number
    zoomRow?: BoundingBox
    played?: BoundingBox
    card?: RectangleDimensions
    beside?: BoundingBox
}): GuildPairBox {
    const across = GuildBox.height / GuildBox.width
    const [first, second] = slots
    const box = (slot: BoundingBox, x: number, y: number, long: number): GuildReadBox => ({
        slot,
        board: { x, y, width: long * across, height: long }
    })
    const abreastIn = (left: number, right: number, top: number, bottom: number) => {
        const room = Math.max(0, right - left)
        const long = Math.max(0, Math.min(bottom - top, (room - PhonePairGap) / 2 / across))
        const short = long * across
        const both = 2 * short + PhonePairGap
        const x = Math.max(left, Math.min((view.width - both) / 2, right - both))
        return [box(first, x, top, long), box(second, x + short + PhonePairGap, top, long)] as const
    }
    if (sideways) {
        const { head, side } = SidewaysRoom
        const beside = card && besideAt(view, card)
        const bottom = Math.min(view.height - ReadChipRoom, zoomRow?.y ?? view.height)
        return {
            boards: abreastIn(side, beside?.x ?? view.width - ReadMargin, head, bottom),
            ...(beside ? { card: beside } : {})
        }
    }
    const widest = Math.max(0, view.width - 2 * ReadMargin)
    if (phone) {
        const bottom = uprightFootOf({ foot, ...(played ? { played } : {}) }) - TabHeight - ChipDrop
        const stacked = Math.min(widest / across, (bottom - ReadMargin - PhonePairGap) / 2)
        if (stacked < StackedLeast) {
            return {
                boards: abreastIn(ReadMargin, view.width - ReadMargin, ReadMargin, bottom)
            }
        }
        const x = (view.width - stacked * across) / 2
        const above = ReadMargin
        const under = above + stacked + PhonePairGap
        const [top, low] = picked === 1 ? [above, under] : [under, above]
        return { boards: [box(first, x, top, stacked), box(second, x, low, stacked)] }
    }
    const tallest = Math.max(0, view.height - 2 * ReadMargin - ReadChipRoom)
    const middledIn = (room: number) => {
        const long = Math.min(
            Math.max(first.width, second.width) * PairGrowth,
            tallest,
            Math.max(0, (room - PairGap) / 2) / across
        )
        const short = long * across
        const x = (view.width - 2 * short - PairGap) / 2
        const y = Math.max(
            ReadMargin,
            Math.min(
                map.y + map.height / 2 - long / 2,
                view.height - ReadMargin - ReadChipRoom - long
            )
        )
        return [box(first, x, y, long), box(second, x + short + PairGap, y, long)] as const
    }
    const whole = middledIn(widest)
    const narrow = deskCard && overCard(whole[1].board, deskCard)
    return {
        boards: narrow ? middledIn(Math.min(widest, shortOf(view, deskCard))) : whole,
        ...(deskCard ? { card: deskCard } : {})
    }
}
