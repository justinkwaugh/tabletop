<script lang="ts">
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { woodOutline } from '$lib/utils/woodShapes.js'

    /** R-4.5.1 */
    let { paint, stars, faded }: { paint: SeatPaint; stars: number; faded: boolean } = $props()

    const Size = 20
    const { face } = woodOutline('pointed', 11, 0)
</script>

<svg
    width={Size}
    height={Size}
    viewBox="-11.5 -11.5 23 23"
    aria-hidden="true"
    data-rank-stars={stars}
>
    <path d={face} fill={paint.fill} stroke={paint.edge}></path>
    <text
        y="4.8"
        text-anchor="middle"
        font-size={stars > 9 ? 12.5 : 14}
        font-weight="700"
        style:font-family="var(--feudum-font-title)"
        fill={paint.ink}>{stars}</text
    >
    {#if faded}
        <PieceVeil shape={face} />
    {/if}
</svg>

<style>
    svg {
        margin-block: -2px;
        pointer-events: none;
    }
</style>
