<script lang="ts">
    import { assetUrl, ReeveAsset } from '$lib/art/assetMap.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { ReevePiece } from '$lib/utils/rankMarkers.js'
    import WoodPiece from './WoodPiece.svelte'

    /** R-4.7 */
    let { paint, shadow = true }: { paint: SeatPaint; shadow?: boolean } = $props()

    const { radius, depth } = ReevePiece
    const Print = radius * 1.8
    let print = $derived(paint.printed ? assetUrl(ReeveAsset) : undefined)
</script>

<g role="img" aria-label="{paint.owner} reeve">
    <WoodPiece shape="disc" {radius} {depth} {paint} {shadow}>
        {#if print}
            <image href={print} x={-Print / 2} y={-Print / 2} width={Print} height={Print}></image>
        {:else}
            <text
                y="4.5"
                text-anchor="middle"
                font-size="13"
                font-weight="700"
                style:font-family="var(--feudum-font-title)"
                fill={paint.ink}>1</text
            >
        {/if}
    </WoodPiece>
</g>
