<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import TwoWayChips from '$lib/components/map/TwoWayChips.svelte'
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import {
        clearShift,
        pairPresses,
        type ChipRoom,
        type StandingBoard
    } from '$lib/model/chipRoom.js'
    import { chipSizesAt } from '$lib/model/chipSize.js'
    import type { GrownWine } from '$lib/model/guildDraft.svelte.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { uprightBox } from '$lib/model/tradeTabs.js'
    import { GuildBox, GuildViewBox } from '$lib/utils/boardGeometry.js'

    /** R-4.10.2 */
    let {
        wine,
        turn,
        board,
        room,
        phone,
        paint,
        press
    }: {
        wine: readonly GrownWine[]
        turn: number
        board: StandingBoard
        room: ChipRoom
        phone: boolean
        paint?: SeatPaint
        press: (action: () => void) => () => void
    } = $props()

    let size = $derived(chipSizesAt(board.unit, phone).pressed)
    let barrel: BoardChip = $derived({
        kind: 'gain',
        tone: 'amber',
        label: 'Into the barrel',
        art: [{ kind: 'barrel' }],
        size
    })
    let supply: BoardChip = $derived({
        kind: 'gain',
        tone: 'amber',
        label: 'To the supply',
        art: [{ kind: 'sack' }],
        size
    })

    function roomOf({ barrel, supply }: GrownWine): BoundingBox {
        const x = Math.min(barrel.x, supply.x)
        const y = Math.min(barrel.y, supply.y)
        return {
            x,
            y,
            width: Math.max(barrel.x + barrel.width, supply.x + supply.width) - x,
            height: Math.max(barrel.y + barrel.height, supply.y + supply.height) - y
        }
    }

    let placed = $derived.by(() => {
        const taken: BoundingBox[] = []
        return wine.map((choice) => {
            const box = roomOf(choice)
            const upright = uprightBox(box, turn)
            const centre = {
                x: upright.x + upright.width / 2,
                y: upright.y + upright.height / 2
            }
            const presses = pairPresses([barrel, supply], centre, board)
            const { x, y } = clearShift(presses, { ...room, clear: [...room.clear, ...taken] })
            taken.push(...presses.map((one) => ({ ...one, x: one.x + x, y: one.y + y })))
            return { choice, box, shift: { x: x / board.unit, y: y / board.unit } }
        })
    })
</script>

<svg
    class="wine-layer"
    viewBox={GuildViewBox}
    width={GuildBox.width}
    height={GuildBox.height}
    pointer-events="none"
    data-wine-layer
>
    {#each placed as { choice, box, shift } (choice.index)}
        <g
            transform="translate({box.x + box.width / 2} {box.y +
                box.height / 2}) rotate({-turn}) translate({shift.x} {shift.y})"
        >
            <TwoWayChips
                choices={[
                    {
                        chip: barrel,
                        press: press(() => choice.press('barrel')),
                        data: { 'data-wine-chip': 'barrel', 'data-wine-of': String(choice.index) }
                    },
                    {
                        chip: supply,
                        press: press(() => choice.press('supply')),
                        data: { 'data-wine-chip': 'supply', 'data-wine-of': String(choice.index) }
                    }
                ]}
                picked={choice.picked === 'barrel' ? 0 : choice.picked === 'supply' ? 1 : undefined}
                {paint}
            />
        </g>
    {/each}
</svg>

<style>
    .wine-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }
</style>
