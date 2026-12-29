<script lang="ts">
    import type { Side } from '@tabletop/kings-valley'
    import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
    import { FACING_VIEWER, lookSheetOf, pieceLook } from '$lib/board/looks.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { decodeImage, isDecoded } from '$lib/board/decodedImages.svelte.js'

    let { side }: { side: Side } = $props()

    const session = getGameSession()
    // From the sheet of the board on show, which holds it even where the board lies flat.
    const sheet = $derived(LOOK_SHEETS[lookSheetOf(session.view.pieceSet, session.view.flat)])
    const part = $derived(sheet.looks[pieceLook(side, 0, false, FACING_VIEWER)])

    // An image drawn while the sheet is still on the way can stay blank until something redraws
    // it, as on the board: the king joins once the sheet is ready, and joining is the redraw.
    const loadSheet = () => {
        void decodeImage(sheet.url)
    }
    // Clipped to its frame, the image is no larger than the look, as LookImage's.
    const uid = $props.id()
    const clipId = `kv-icon-${uid}`
</script>

<!-- The inner window clips the sheet to the look alone. -->
<svg
    viewBox="0 0 {part.width} {part.height}"
    width="100%"
    height="100%"
    aria-hidden="true"
    {@attach loadSheet}
>
    {#if isDecoded(sheet.url)}
        <svg
            width={part.width}
            height={part.height}
            viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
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
    {/if}
</svg>

<style>
    svg {
        overflow: hidden;
    }
</style>
