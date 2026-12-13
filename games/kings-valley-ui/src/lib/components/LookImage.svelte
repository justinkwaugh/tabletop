<svelte:options namespace="svg" />

<script lang="ts">
    import { LOOK_SHEET, PIECE_LOOKS, type PieceLook } from '$lib/board/pieceLooks.js'
    import { isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { CELL } from '$lib/board/view.js'

    // A pre-rendered look, its own part of the looks' sheet, placed from the piece's anchor. The
    // sheet shows through a window the look's size, which clips it to the look. Sizes on the
    // sheet are in squares; the board draws in units of CELL to a square. The pieces' sheet unless
    // another is given.
    let {
        look,
        sheet = LOOK_SHEET,
        looks = PIECE_LOOKS
    }: {
        look: string
        sheet?: { url: string; width: number; height: number }
        looks?: Record<string, PieceLook>
    } = $props()

    const part = $derived(looks[look])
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
</style>
