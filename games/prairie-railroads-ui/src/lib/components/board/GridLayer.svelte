<script lang="ts">
    import { GRID_BAND, type BoardLayout } from '$lib/utils/boardLayout.js'

    let { layout }: { layout: BoardLayout } = $props()

    // The column numbers stand just inside the land's north edge.
    const NUMBER_Y = GRID_BAND + 20
    // The grid is a faint ink wash, so it reads the same across the land's west-to-east wash.
    const GRID_OPACITY = 0.12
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
            stroke="var(--pr-ink)"
            stroke-opacity={GRID_OPACITY}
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
