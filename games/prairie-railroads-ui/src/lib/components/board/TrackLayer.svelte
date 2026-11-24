<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CUBE_RADIUS, type BoardLayout } from '$lib/utils/boardLayout.js'
    import { oneWayArrow, pointList } from '$lib/utils/mapGeometry.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { layout }: { layout: BoardLayout } = $props()

    const gameSession = getGameSession()

    const builtBy: Map<string, RailroadId> = $derived(
        new Map(gameSession.shownState.track.map((built) => [built.linkId, built.railroadId]))
    )

    const segments = $derived(
        layout.map.links.map((trackLink) => {
            const placed = layout.links[trackLink.id]
            const railroadId = builtBy.get(trackLink.id)
            const tail = trackLink.oneWayFrom === trackLink.ends[1] ? placed.to : placed.from
            const head = tail === placed.from ? placed.to : placed.from
            return {
                id: trackLink.id,
                placed,
                fill: railroadId ? RAILROAD_STYLE[railroadId].fill : undefined,
                arrow: trackLink.oneWayFrom ? pointList(oneWayArrow(tail, head)) : undefined
            }
        })
    )
</script>

<g class="track">
    {#each segments as segment (segment.id)}
        <line
            x1={segment.placed.from.x}
            y1={segment.placed.from.y}
            x2={segment.placed.to.x}
            y2={segment.placed.to.y}
            stroke={segment.fill ?? 'var(--pr-track)'}
            stroke-width={segment.fill ? 5 : 2.5}
        ></line>
    {/each}
    {#each segments as segment (segment.id)}
        {#if segment.arrow}
            <polygon points={segment.arrow} fill="var(--pr-ink)"></polygon>
        {/if}
        {#if segment.fill}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS}
                fill={segment.fill}
                stroke="var(--pr-panel)"
                stroke-width="1.5"
            ></circle>
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS + 0.8}
                fill="none"
                stroke="var(--pr-ink)"
                stroke-width="0.8"
            ></circle>
        {:else}
            <circle
                cx={segment.placed.cube.x}
                cy={segment.placed.cube.y}
                r={CUBE_RADIUS - 1}
                fill="var(--pr-panel)"
                stroke="var(--pr-cube)"
                stroke-width="1.3"
            ></circle>
        {/if}
    {/each}
</g>
