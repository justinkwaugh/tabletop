<script lang="ts">
    import { pieceColor, pieceSize } from '@tabletop/homeworlds'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { FIGURE_SHIP, FIGURE_VIEW, figureBounds } from '$lib/board/figure.js'
    import { yawOf } from '$lib/board/layout.js'
    import Pyramid from './Pyramid.svelte'

    // A pyramid drawn in a line of text as it looks on the table: standing as a star, turned as
    // it stands on the map, or lying and pointing right as a ship. Sizes compare: every piece is
    // drawn at the same scale, in ems so it follows the text.
    let { piece, ship = false }: { piece: number; ship?: boolean } = $props()

    // Ems per table unit.
    const UNIT = 0.019

    const size = $derived(pieceSize(piece))
    const color = $derived(pieceColor(piece))
    const pose = $derived<PyramidPose>(
        ship ? FIGURE_SHIP : { kind: 'star', yaw: yawOf(piece), lift: 0 }
    )
    const bounds = $derived(figureBounds([{ size, pose }]))
</script>

<svg
    class="piece-icon"
    viewBox="{bounds.left} {bounds.top} {bounds.width} {bounds.height}"
    style:width="{bounds.width * UNIT}em"
    style:height="{bounds.height * UNIT}em"
    aria-label="{['', 'Small', 'Medium', 'Large'][size]} {color} {ship ? 'ship' : 'star'}"
    role="img"
>
    <Pyramid {color} {size} {pose} view={FIGURE_VIEW} />
</svg>

<style>
    /* Centred on the line, and kept out of the line's height so a Large piece doesn't push
       the lines apart. */
    .piece-icon {
        display: inline-block;
        overflow: visible;
        vertical-align: middle;
        margin-block: -0.35em;
    }
</style>
