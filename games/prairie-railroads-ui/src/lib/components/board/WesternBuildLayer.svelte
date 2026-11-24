<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { BoardLayout } from '$lib/utils/boardLayout.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    const CUBE_SIZE = 14

    const builtBy: Map<string, RailroadId> = $derived(
        new Map(
            gameSession.shownState.westernBuilds.map((built) => [built.boxId, built.railroadId])
        )
    )
</script>

<g class="western">
    {#each layout.westernBoxes as box (box.id)}
        {@const railroadId = builtBy.get(box.id)}
        {@const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 }}
        <line
            x1={box.x + box.width}
            y1={centre.y}
            x2={box.leaderTo.x}
            y2={box.leaderTo.y}
            stroke="var(--pr-cube)"
            stroke-width="1.3"
            stroke-dasharray="2 3"
        ></line>
        <text class="row" x={centre.x} y={box.y - 3}>{box.row}</text>
        <rect
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            rx="3"
            fill="var(--pr-panel)"
            stroke="var(--pr-ink)"
            stroke-width="1.5"
        ></rect>
        {#if railroadId}
            <rect
                x={centre.x - CUBE_SIZE / 2}
                y={centre.y - CUBE_SIZE / 2}
                width={CUBE_SIZE}
                height={CUBE_SIZE}
                fill={RAILROAD_STYLE[railroadId].fill}
                stroke="var(--pr-panel)"
                stroke-width="1.5"
            ></rect>
        {:else}
            <text class="mark" x={centre.x} y={centre.y} dy={14 * 0.35}>W</text>
        {/if}
    {/each}
</g>

<style>
    .row {
        fill: var(--pr-muted);
        font-size: 10px;
        font-weight: 700;
        text-anchor: middle;
    }

    .mark {
        fill: var(--pr-ink);
        font-size: 14px;
        font-weight: 800;
        text-anchor: middle;
    }
</style>
