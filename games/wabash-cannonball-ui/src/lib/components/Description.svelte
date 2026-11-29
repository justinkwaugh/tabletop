<script lang="ts">
    import type { Description } from '$lib/utils/describeAction.js'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'

    let { description }: { description: Description } = $props()
</script>

{#each description as segment, index (index)}
    {#if typeof segment === 'string'}
        <span>{segment}</span>
    {:else if 'playerId' in segment}
        <SeatName playerId={segment.playerId} />
    {:else}
        <RailroadBadge railroadId={segment.railroadId} />
    {/if}
{/each}
