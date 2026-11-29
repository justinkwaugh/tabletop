<script lang="ts">
    import { GRID_BAND, type BoardLayout } from '$lib/utils/boardLayout.js'

    let { layout }: { layout: BoardLayout } = $props()
</script>

<g class="grid" aria-hidden="true">
    {#each layout.numberedColumns as column (column)}
        <text x={layout.columnX(column)} y={GRID_BAND / 2} dy="3.5">{column}</text>
    {/each}
    {#each layout.rows as row (row)}
        <text x={layout.width - GRID_BAND / 2} y={layout.rowY(row)} dy="3.5">{row}</text>
    {/each}
</g>

<style>
    .grid text {
        fill: var(--pr-grid);
        font-size: 10px;
        text-anchor: middle;
    }
</style>
