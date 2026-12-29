<script lang="ts">
    import type { HydratedRoadsAndBoatsGameState } from '@tabletop/roads-and-boats'
    import type { Standing } from '$lib/map/arrangement.js'
    import { unplayedSpots } from '$lib/map/unplayed.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { clockHands } from '$lib/pieces/clockHands.js'

    const RADIUS = 27

    let {
        gameState,
        standing
    }: { gameState: HydratedRoadsAndBoatsGameState; standing: readonly Standing[] } = $props()

    const { planning } = getGameSession()

    const spots = $derived(
        planning.unplayed ? unplayedSpots(planning.unplayed, standing, gameState) : []
    )
</script>

{#each spots as { key, at } (key)}
    <g transform="translate({at.x.toFixed(1)} {at.y.toFixed(1)})">
        <circle r={RADIUS}></circle>
        <path d={clockHands(RADIUS)}></path>
    </g>
{/each}

<style>
    circle {
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 6.5;
    }

    path {
        fill: none;
        stroke: #1d1713;
        stroke-linecap: round;
        stroke-width: 6;
    }
</style>
