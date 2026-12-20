<svelte:options namespace="svg" />

<script lang="ts">
    import { LOOK_SHEET, type PieceLook } from '$lib/board/pieceLooks.js'
    import { lookSheetReady } from '$lib/board/lookSheet.svelte.js'

    // A pre-rendered look, its own part of the looks' sheet, placed from the piece's base centre.
    // The sheet shows through a window the look's size, which clips it to the look. Drawn once the
    // sheet is ready (board/lookSheet.svelte.ts).
    let { look, class: className }: { look: PieceLook; class?: string } = $props()
</script>

{#if lookSheetReady()}
    <svg
        class={className}
        x={look.x}
        y={look.y}
        width={look.width}
        height={look.height}
        viewBox="{look.sheetX} {look.sheetY} {look.width} {look.height}"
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
