<script lang="ts">
    import type { AmazonColor } from '@tabletop/amazons'
    import { LOOK_SHEET, PIECE_LOOKS } from '$lib/board/pieceLooks.js'
    import { amazonLook } from '$lib/board/looks.js'

    // An amazon as the tilted board shows her, turned three-quarters towards the viewer, from the
    // looks' sheet, filling its box.
    let { color }: { color: AmazonColor } = $props()

    const HEADING = 3
    const part = $derived(PIECE_LOOKS[amazonLook(color, HEADING, false)])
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
        filter: drop-shadow(0 2px 2px rgb(10 10 5 / 0.35));
    }
</style>
