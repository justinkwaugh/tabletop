<script lang="ts">
    import type { Side } from '@tabletop/kings-valley'
    import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
    import { FACING_VIEWER, lookSheetOf, pieceLook } from '$lib/board/looks.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A side's king as the tilted board shows it, facing out, filling its box: from the sheet of
    // the board on show, which holds it for this even where the board lies flat.
    let { side }: { side: Side } = $props()

    const session = getGameSession()
    const sheet = $derived(LOOK_SHEETS[lookSheetOf(session.view.shape, session.view.flat)])
    const part = $derived(sheet.looks[pieceLook(side, 0, false, FACING_VIEWER)])
</script>

<svg
    viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
    width="100%"
    height="100%"
    aria-hidden="true"
>
    <image href={sheet.url} width={sheet.width} height={sheet.height}></image>
</svg>

<style>
    svg {
        overflow: hidden;
    }
</style>
