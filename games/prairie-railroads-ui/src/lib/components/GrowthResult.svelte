<script lang="ts">
    import type { GrowthResult } from '$lib/utils/growth.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Die from './Die.svelte'
    import RailroadBadge from './RailroadBadge.svelte'

    let { result }: { result: GrowthResult } = $props()

    const gameSession = getGameSession()

    const cityName = (cityId: string) => gameSession.gameState.map.city(cityId).name
</script>

<div class="growth">
    <span class="dice"><Die value={result.dice[0]} /><Die value={result.dice[1]} /></span>
    {#if result.bothGrown}
        <span>{cityName(result.bothGrown[0])} and {cityName(result.bothGrown[1])} have grown</span>
    {/if}
    {#if result.grown}
        <span class="grew">{cityName(result.grown.cityId)} grew</span>
        {#each result.grown.gains as gain (gain.railroadId)}
            <span class="gain"><RailroadBadge railroadId={gain.railroadId} /> +${gain.gain}</span>
        {/each}
    {/if}
</div>

<style>
    .growth {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 10px;
        font-size: 15px;
    }

    .dice {
        display: inline-flex;
        gap: 4px;
    }

    .grew {
        font-weight: 700;
    }

    .gain {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        color: var(--pr-ink-soft);
        font-size: 13px;
    }
</style>
