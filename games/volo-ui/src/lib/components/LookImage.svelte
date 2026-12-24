<svelte:options namespace="svg" />

<script lang="ts">
    import { LOOK_SHEET, type PieceLook } from '$lib/board/pieceLooks.js'
    import { lookSheetReady } from '$lib/board/lookSheet.svelte.js'

    // A pre-rendered look, its own part of the looks' sheet, placed from the piece's base centre.
    // The sheet shows through a window the look's size, which clips it to the look. Drawn once the
    // sheet is ready (board/lookSheet.svelte.ts).
    let { look, class: className }: { look: PieceLook; class?: string } = $props()

    // The image is the whole sheet, so without a clip WebKit sizes the piece's repaint area, and
    // every fade of it, to the sheet.
    const uid = $props.id()
    const clipId = `volo-look-${uid}`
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
        <clipPath id={clipId}>
            <rect x={look.sheetX} y={look.sheetY} width={look.width} height={look.height}></rect>
        </clipPath>
        <image
            href={LOOK_SHEET.url}
            width={LOOK_SHEET.width}
            height={LOOK_SHEET.height}
            clip-path="url(#{clipId})"
        ></image>
    </svg>
{/if}

<style>
    svg {
        overflow: hidden;
        pointer-events: none;
    }
</style>
