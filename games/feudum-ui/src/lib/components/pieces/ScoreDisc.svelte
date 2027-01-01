<script lang="ts">
    import { scoreShade } from '$lib/model/scoreShade.js'
    import { scoreText } from '$lib/model/seatPanel.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'

    let {
        paint,
        score,
        laurelled,
        size
    }: { paint: SeatPaint; score?: number; laurelled: boolean; size: number } = $props()

    const LeafAngles = [38, 62, 86, 110, 134, 156]
    const Branches = [1, -1]
    const Stem = 'M 1 17.6 A 17.6 17.6 0 0 0 16.8 -5'
    /** Every leaf's dark back lies under every gold leaf. */
    const Layers = [
        {
            stem: 'var(--feudum-laurel-back)',
            leaf: 'var(--feudum-laurel-back)',
            width: 5,
            rx: 6.2,
            ry: 3.6
        },
        {
            stem: 'var(--feudum-laurel-stem)',
            leaf: 'var(--feudum-laurel)',
            width: 1.4,
            rx: 5,
            ry: 2.3
        }
    ]
    const TypeSizes = [17, 17, 12.5, 9.5]
    /** docs/phone-rendering.md: the alphabetic baseline, moved by the type's own measure. */
    const DigitDrop = 0.35

    let text = $derived(score === undefined ? undefined : scoreText(score))
    let type = $derived(TypeSizes[Math.min(text?.length ?? 1, TypeSizes.length) - 1])
</script>

<svg viewBox="-20 -20 40 40" width={size} height={size} overflow="visible" aria-hidden="true">
    {#if laurelled}
        <g data-score-leader>
            {#each Layers as { stem, leaf, width, rx, ry } (width)}
                {#each Branches as side (side)}
                    <g transform="scale({side} 1)">
                        <path
                            d={Stem}
                            fill="none"
                            stroke={stem}
                            stroke-width={width}
                            stroke-linecap="round"
                        ></path>
                        {#each LeafAngles as angle (angle)}
                            <ellipse
                                {rx}
                                {ry}
                                transform="rotate({270 - angle}) translate(-17.4 0) rotate(62)"
                                fill={leaf}
                            ></ellipse>
                        {/each}
                    </g>
                {/each}
            {/each}
        </g>
    {/if}
    <circle
        r="13.4"
        style:fill={text ? scoreShade(paint.fill) : paint.fill}
        stroke="var(--feudum-score-ink)"
        stroke-width="1.8"
        data-score-disc={text && ''}
    ></circle>
    {#if text}
        <text
            y={type * DigitDrop}
            text-anchor="middle"
            font-size={type}
            font-weight="800"
            style:font-family="var(--feudum-font-number)"
            fill="var(--feudum-score-ink)"
            data-score-number>{text}</text
        >
    {/if}
</svg>
