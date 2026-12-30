<script lang="ts">
    import TwoWayChips from '$lib/components/map/TwoWayChips.svelte'
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import {
        clearShift,
        pairPresses,
        type ChipRoom,
        type StandingBoard
    } from '$lib/model/chipRoom.js'
    import { chipLayout } from '$lib/model/chipLayout.js'
    import { chipSizesAt, type ChipSize } from '$lib/model/chipSize.js'
    import type { CountPlace } from '$lib/model/countPlace.js'
    import type { PairCount, PairCounts } from '$lib/model/guildPair.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { uprightBox } from '$lib/model/tradeTabs.js'
    import { GuildBox, GuildViewBox } from '$lib/utils/boardGeometry.js'

    /** R-4.6.1 */
    let {
        counts,
        turn,
        board,
        room,
        phone,
        stands,
        paint,
        press
    }: {
        counts: PairCounts
        turn: number
        board: StandingBoard
        room: ChipRoom
        phone: boolean
        stands?: CountPlace
        paint?: SeatPaint
        press: (action: () => void) => () => void
    } = $props()

    const CloseGap = 2

    const chipOf = (choice: PairCount, size: ChipSize): BoardChip => ({
        kind: 'gain',
        tone: 'amber',
        label: choice.label,
        art: [
            { kind: 'line', across: choice.across, count: choice.lines },
            { kind: 'seatDisc', count: choice.points }
        ],
        size
    })

    let size = $derived.by((): ChipSize => {
        const pressed = chipSizesAt(board.unit, phone).pressed
        const widest = stands ? stands.widest / board.unit : Infinity
        return counts.choices.some((choice) => chipLayout(chipOf(choice, pressed)).width > widest)
            ? { ...pressed, widest, gap: CloseGap }
            : pressed
    })
    let chips = $derived([
        chipOf(counts.choices[0], size),
        chipOf(counts.choices[1], size)
    ] as const)
    let placed = $derived.by(() => {
        const { x, y, width, height } = counts.room
        const upright = uprightBox(counts.room, turn)
        const centre = { x: upright.x + upright.width / 2, y: upright.y + upright.height / 2 }
        const shift = stands
            ? {
                  x: stands.at.x - board.box.x - centre.x * board.unit,
                  y: stands.at.y - board.box.y - centre.y * board.unit
              }
            : clearShift(pairPresses(chips, centre, board), room)
        return `translate(${x + width / 2} ${y + height / 2}) rotate(${-turn}) translate(${shift.x / board.unit} ${shift.y / board.unit})`
    })

    let picked: 0 | 1 | undefined = $derived(
        counts.picked === undefined ? undefined : counts.choices[0].count === counts.picked ? 0 : 1
    )
</script>

<svg
    class="count-layer"
    viewBox={GuildViewBox}
    width={GuildBox.width}
    height={GuildBox.height}
    pointer-events="none"
    data-pair-counts
>
    <g transform={placed}>
        <TwoWayChips
            choices={[
                {
                    chip: chips[0],
                    press: press(counts.choices[0].press),
                    data: {
                        'data-pair-count': counts.choices[0].count,
                        'data-pair-count-lines': String(counts.choices[0].lines),
                        'data-pair-count-vp': String(counts.choices[0].points)
                    }
                },
                {
                    chip: chips[1],
                    press: press(counts.choices[1].press),
                    data: {
                        'data-pair-count': counts.choices[1].count,
                        'data-pair-count-lines': String(counts.choices[1].lines),
                        'data-pair-count-vp': String(counts.choices[1].points)
                    }
                }
            ]}
            {picked}
            {paint}
        />
    </g>
</svg>

<style>
    .count-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }
</style>
