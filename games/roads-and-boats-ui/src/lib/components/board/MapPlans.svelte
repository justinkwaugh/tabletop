<script lang="ts">
    import type { HydratedRoadsAndBoatsGameState } from '@tabletop/roads-and-boats'
    import type { Standing } from '$lib/map/arrangement.js'
    import { unplayedSpots } from '$lib/map/unplayed.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ClockFace from '../ui/ClockFace.svelte'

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
    <g transform="translate({at.x.toFixed(1)} {at.y.toFixed(1)}) scale(2.62)"><ClockFace /></g>
{/each}
