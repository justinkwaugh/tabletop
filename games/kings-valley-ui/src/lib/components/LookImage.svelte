<svelte:options namespace="svg" />

<script lang="ts">
    import type { LookSheet } from '$lib/board/pieceLooks.js'
    import { isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { CELL } from '$lib/board/view.js'

    // A pre-rendered look, its own part of a looks' sheet, placed from the piece's anchor. The
    // sheet shows through a window the look's size, which clips it to the look. Sizes on the
    // sheet are in squares; the board draws in units of CELL to a square.
    let { look, sheet }: { look: string; sheet: LookSheet } = $props()

    const part = $derived(sheet.looks[look])
</script>

{#if part && isDecoded(sheet.url)}
    <svg
        x={part.x * CELL}
        y={part.y * CELL}
        width={part.width * CELL}
        height={part.height * CELL}
        viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
        data-look={look}
    >
        <image href={sheet.url} width={sheet.width} height={sheet.height}></image>
    </svg>
{/if}

<style>
    svg {
        overflow: hidden;
        pointer-events: none;
    }

    /* Firefox drawing on the GPU places a look either as an image of its own, snapped to device
       pixels, or painted along with the shapes round it, unsnapped, and it switches as the marks
       come and go and pieces move: every piece on the board shifts by up to a pixel and back.
       An image not quite opaque is always painted, so each piece stays where it is. WebKit would
       draw each such image offscreen, so only Firefox gets it. */
    @supports (-moz-appearance: none) {
        image {
            opacity: 0.999;
        }
    }
</style>
