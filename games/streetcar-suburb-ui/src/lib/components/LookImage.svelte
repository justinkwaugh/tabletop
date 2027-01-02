<svelte:options namespace="svg" />

<script lang="ts">
    import type { LookSheet } from '$lib/board/pieceLooks.js'
    import { isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { CELL } from '$lib/board/view.js'

    // Sizes on the sheet are in squares; the board draws CELL units to a square.
    let { look, sheet }: { look: string; sheet: LookSheet } = $props()

    // The window alone leaves the image the whole sheet's size, and WebKit sizes a piece's repaint,
    // and any fade over it, to that; clipped to its frame, the image is no larger than the look.
    const uid = $props.id()
    const clipId = `sc-look-${uid}`
    const part = $derived(sheet.looks[look])
</script>

<!-- Another sheet is drawn by new elements: a phone can leave an image blank when its picture is
     changed under it, until something else redraws it. -->
{#if part && isDecoded(sheet.url)}
    {#key sheet.url}
        <svg
            x={part.x * CELL}
            y={part.y * CELL}
            width={part.width * CELL}
            height={part.height * CELL}
            viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
            data-look={look}
        >
            <clipPath id={clipId}>
                <rect x={part.sheetX} y={part.sheetY} width={part.width} height={part.height}
                ></rect>
            </clipPath>
            <image
                href={sheet.url}
                width={sheet.width}
                height={sheet.height}
                clip-path="url(#{clipId})"
            ></image>
        </svg>
    {/key}
{/if}

<style>
    svg {
        overflow: hidden;
        pointer-events: none;
    }

    /* Firefox on the GPU snaps a look to device pixels or not as marks come and go, shifting every
    piece by up to a pixel; an image not quite opaque is always painted. WebKit would draw each such
    image offscreen, so only Firefox gets it. */
    @supports (-moz-appearance: none) {
        image {
            opacity: 0.999;
        }
    }
</style>
