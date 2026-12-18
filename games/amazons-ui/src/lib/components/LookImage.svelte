<svelte:options namespace="svg" />

<script lang="ts">
    import {
        LOOK_SHEET,
        PIECE_LOOKS,
        type LookSheet,
        type PieceLook
    } from '$lib/board/pieceLooks.js'
    import { isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { CELL } from '$lib/board/view.js'

    // A pre-rendered look, its own part of the looks' sheet, placed from the piece's anchor. The
    // sheet shows through a window the look's size, which clips it to the look. The sheet is laid
    // out in its own pixels, drawn at about its size: in Firefox, under the board's zoom, a sheet
    // stretched from smaller units moved its pieces by whole pixels as the board repainted.
    // The pieces' sheet unless another is given.
    let {
        look,
        sheet = LOOK_SHEET,
        looks = PIECE_LOOKS
    }: {
        look: string
        sheet?: LookSheet
        looks?: Record<string, PieceLook>
    } = $props()

    const part = $derived(looks[look])
    // Board units to a pixel of the sheet.
    const unit = $derived(CELL / sheet.perSquare)
</script>

{#if part && isDecoded(sheet.url)}
    <svg
        x={part.x * unit}
        y={part.y * unit}
        width={part.width * unit}
        height={part.height * unit}
        viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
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
