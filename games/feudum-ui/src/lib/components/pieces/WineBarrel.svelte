<script lang="ts">
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { BarrelPath } from '$lib/utils/trackShape.js'
    import GoodToken from './GoodToken.svelte'

    /** R-4.10.2 */
    let {
        paint,
        size,
        dim = false,
        bare = false
    }: { paint: SeatPaint; size: number; dim?: boolean; bare?: boolean } = $props()

    const Sulfur = 10
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" data-wine-barrel>
    <path d={BarrelPath} fill={paint.fill} stroke="var(--feudum-map-ink)" stroke-width="1.4"></path>
    {#if !bare}
        <GoodToken good="sulfur" size={Sulfur} x={12 - Sulfur / 2} y={12 - Sulfur / 2} />
    {/if}
    {#if dim}
        <PieceVeil shape={BarrelPath} />
    {/if}
</svg>
