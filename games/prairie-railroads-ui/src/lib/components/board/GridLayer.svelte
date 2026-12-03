<script lang="ts">
    import type { BoardLookPreference } from '@tabletop/prairie-railroads'
    import { GRID_BAND, type BoardLayout } from '$lib/utils/boardLayout.js'
    import { GRID_LINE } from '$lib/utils/boardLook.js'

    let { layout, look }: { layout: BoardLayout; look: BoardLookPreference } = $props()

    // The column numbers stand just inside the land's north edge.
    const NUMBER_Y = GRID_BAND + 20
    const ink = $derived(GRID_LINE[look])
</script>

<!-- A faint grid, as Preussische Ostbahn draws one; the row letters stand over the Western Build
     boxes. -->
<g class="grid" aria-hidden="true">
    {#each layout.gridLines as line, index (index)}
        <line
            x1={line.from.x}
            y1={line.from.y}
            x2={line.to.x}
            y2={line.to.y}
            stroke={ink.stroke}
            stroke-opacity={ink.opacity}
            stroke-width="1"
        ></line>
    {/each}
    {#each layout.numberedColumns as column (column)}
        <text x={layout.columnX(column)} y={NUMBER_Y}>{column}</text>
    {/each}
</g>

<style>
    .grid text {
        fill: var(--pr-grid);
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 10px;
        text-anchor: middle;
    }
</style>
