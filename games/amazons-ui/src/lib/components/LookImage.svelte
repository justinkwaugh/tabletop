<svelte:options namespace="svg" />

<script lang="ts">
    import { LOOK_SHEET, PIECE_LOOKS } from '$lib/board/pieceLooks.js'
    import { isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { CELL } from '$lib/board/view.js'

    // A pre-rendered look, its own part of the looks' sheet, placed from the piece's anchor. The
    // sheet shows through a window the look's size, which clips it to the look. Sizes on the
    // sheet are in squares; the board draws in units of CELL to a square.
    let { look }: { look: string } = $props()

    const part = $derived(PIECE_LOOKS[look])
</script>

{#if isDecoded(LOOK_SHEET.url)}
    <svg
        x={part.x * CELL}
        y={part.y * CELL}
        width={part.width * CELL}
        height={part.height * CELL}
        viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
    >
        <image href={LOOK_SHEET.url} width={LOOK_SHEET.width} height={LOOK_SHEET.height}></image>
    </svg>
{/if}

<style>
    svg {
        overflow: hidden;
        pointer-events: none;
    }
</style>
