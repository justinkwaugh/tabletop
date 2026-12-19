<script lang="ts">
    import type { Look } from '$lib/board/looks.js'

    // One pre-rendered piece, drawn from its sheet at the given height in pixels.
    let { look, height = 28 }: { look: Look; height?: number } = $props()

    const cell = $derived(look.sheet.cell)
</script>

<svg
    class="piece-icon"
    viewBox="{look.column * cell.width} {look.row * cell.height} {cell.width} {cell.height}"
    {height}
    width={(height * cell.width) / cell.height}
    aria-hidden="true"
>
    <image href={look.sheet.url} width={look.sheet.width} height={look.sheet.height}></image>
</svg>

<style>
    .piece-icon {
        display: inline-block;
        flex-shrink: 0;
    }
</style>
