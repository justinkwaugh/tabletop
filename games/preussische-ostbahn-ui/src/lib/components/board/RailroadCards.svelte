<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import RailroadCard from './RailroadCard.svelte'

    const gameSession = getGameSession()
    const geometry = $derived(gameSession.geometry)
    const columns = $derived(geometry.layout.cardColumns)
    const { width, height } = $derived(geometry.cardSize)
</script>

{#each gameSession.map.railroadIds as railroadId, index (railroadId)}
    <RailroadCard
        {railroadId}
        x={geometry.cards.x + (index % columns) * (width + geometry.cardGap)}
        y={geometry.cards.y + Math.floor(index / columns) * (height + geometry.cardGap)}
        {width}
        {height}
    />
{/each}
