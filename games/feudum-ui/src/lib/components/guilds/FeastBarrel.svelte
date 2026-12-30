<script lang="ts">
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { BarrelPath } from '$lib/utils/trackShape.js'

    /** R-3.16.3, R-4.10.2 */
    let {
        paint,
        size,
        x,
        y,
        plated = false
    }: {
        paint: SeatPaint | undefined
        size: number
        x?: number
        y?: number
        plated?: boolean
    } = $props()

    /** In the barrel's 24 units. */
    const Whole = 13
    const sulfur = $derived(plated ? 11 : Whole)
</script>

<svg viewBox="0 0 24 24" {x} {y} width={size} height={size} aria-hidden="true" data-feast-barrel>
    <path
        d={BarrelPath}
        fill={paint?.fill ?? 'var(--feudum-wood-piece)'}
        stroke={paint?.edge ?? 'var(--feudum-map-ink)'}
        stroke-width="1.2"
    ></path>
    {#if plated}
        <rect
            x={(24 - Whole) / 2}
            y={(24 - Whole) / 2}
            width={Whole}
            height={Whole}
            rx="2.5"
            fill="var(--feudum-good-plate)"
        ></rect>
    {/if}
    <GoodToken good="sulfur" size={sulfur} x={(24 - sulfur) / 2} y={(24 - sulfur) / 2} />
</svg>
