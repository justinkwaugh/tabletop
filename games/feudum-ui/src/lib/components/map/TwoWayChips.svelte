<script lang="ts">
    import type { BoardChip } from '$lib/model/boardOffer.js'
    import { twoWayAt } from '$lib/model/chipPairs.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { sizeOf } from '$lib/model/chipSize.js'
    import { chipLayout } from '$lib/model/spaceChips.js'
    import PickChip from './PickChip.svelte'

    interface Choice {
        readonly chip: BoardChip
        readonly press: () => void
        readonly data?: Readonly<Record<`data-${string}`, string>>
    }

    let {
        choices,
        y = 0,
        picked,
        paint
    }: {
        choices: readonly [Choice, Choice]
        y?: number
        picked?: 0 | 1
        paint?: SeatPaint
    } = $props()

    const PickedGap = 3

    let at = $derived(twoWayAt(choices[0].chip, choices[1].chip))

    function onKey(press: () => void) {
        return (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                press()
            }
        }
    }
</script>

<g transform="translate(0 {y})" data-two-way>
    {#each choices as { chip, press, data }, index (index)}
        {@const { width, height, scale } = chipLayout(chip)}
        {@const ring = PickedGap * scale}
        <g
            transform="translate({at[index]} 0)"
            role="button"
            tabindex="0"
            aria-label={chip.label}
            aria-pressed={picked === index}
            data-two-way-choice={index}
            {...data}
            onkeydown={onKey(press)}
        >
            <PickChip
                {chip}
                {press}
                reach={{ up: sizeOf(chip).press, down: sizeOf(chip).press }}
                {paint}
            />
            {#if picked === index}
                <rect
                    x={-width / 2 - ring}
                    y={-height / 2 - ring}
                    width={width + 2 * ring}
                    height={height + 2 * ring}
                    rx={height / 2 + ring}
                    fill="none"
                    stroke="var(--feudum-accent)"
                    stroke-width={4 * scale}
                    pointer-events="none"
                    data-two-way-picked
                ></rect>
            {/if}
        </g>
    {/each}
</g>
