<script lang="ts">
    import { BirdColor } from '@tabletop/volo'
    import { VIEWS } from '$lib/board/geometry.js'
    import { pieceLook } from '$lib/board/pieces.js'
    import { LOOK_SHEET } from '$lib/board/pieceLooks.js'
    import { loadLookSheet, lookSheetReady } from '$lib/board/lookSheet.svelte.js'

    // A bird's piece, small, for cards and history lines: the board's own look, a pebble pointing
    // up and to the right, its part of the looks' sheet.
    let { color, size = 16 }: { color: BirdColor; size?: number } = $props()
    const look = $derived(
        pieceLook(VIEWS.tilted, color === BirdColor.Yellow ? 'yellow' : 'blue', 1)
    )

    // The box round the pebble's base centre the icon frames it in, in board units: `size` wide,
    // with room round the pebble, so lines keep their spacing.
    const FRAME = { x: -30.893, y: -32.546, width: 61.92, height: 56.16 }
    // Pixels per board unit.
    const scale = $derived(size / FRAME.width)
</script>

<span
    class="bird-icon"
    style:width="{size}px"
    style:height="{FRAME.height * scale}px"
    aria-hidden="true"
    {@attach loadLookSheet}
>
    {#if lookSheetReady()}
        <span
            class="look"
            style:left="{(look.x - FRAME.x) * scale}px"
            style:top="{(look.y - FRAME.y) * scale}px"
            style:width="{look.width * scale}px"
            style:height="{look.height * scale}px"
            style:background-image="url('{LOOK_SHEET.url}')"
            style:background-size="{LOOK_SHEET.width * scale}px {LOOK_SHEET.height * scale}px"
            style:background-position="{-look.sheetX * scale}px {-look.sheetY * scale}px"
        ></span>
    {/if}
</span>

<style>
    .bird-icon {
        position: relative;
        display: inline-block;
    }

    .look {
        position: absolute;
        background-repeat: no-repeat;
    }
</style>
