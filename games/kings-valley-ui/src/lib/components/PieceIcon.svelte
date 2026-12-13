<script lang="ts">
    import type { Side } from '@tabletop/kings-valley'
    import { LOOK_SHEET, PIECE_LOOKS } from '$lib/board/pieceLooks.js'
    import { FACING_VIEWER, pieceLook, type PieceKind } from '$lib/board/looks.js'

    // A piece as the tilted board shows it, facing out, from the looks' sheet, filling its box.
    let { side, kind = 'king' }: { side: Side; kind?: PieceKind } = $props()

    const part = $derived(PIECE_LOOKS[pieceLook(kind, side, false, FACING_VIEWER)])
</script>

<svg
    viewBox="{part.sheetX} {part.sheetY} {part.width} {part.height}"
    width="100%"
    height="100%"
    aria-hidden="true"
>
    <image href={LOOK_SHEET.url} width={LOOK_SHEET.width} height={LOOK_SHEET.height}></image>
</svg>

<style>
    svg {
        overflow: hidden;
    }
</style>
