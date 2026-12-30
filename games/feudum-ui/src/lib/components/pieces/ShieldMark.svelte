<script lang="ts">
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { ShieldPath } from '$lib/utils/pieceShapes.js'

    /** R-4.8.2 */
    let {
        paint,
        size = 24,
        x = 0,
        y = 0
    }: { paint: SeatPaint; size?: number; x?: number; y?: number } = $props()

    let label = $derived(`${paint.owner} shield`)
</script>

<svg {x} {y} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label}>
    <title>{label}</title>
    <path
        d={ShieldPath}
        fill={paint.fill}
        stroke={paint.edge}
        stroke-width="1.6"
        stroke-linejoin="round"
    ></path>
</svg>
