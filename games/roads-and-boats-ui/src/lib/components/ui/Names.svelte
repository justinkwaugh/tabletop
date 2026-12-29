<script lang="ts">
    import Name from './Name.svelte'

    let { playerIds }: { playerIds: readonly string[] } = $props()
</script>

{#each playerIds as playerId, index (playerId)}
    {#if index > 0 && index === playerIds.length - 1}{' '}and{/if}
    <Name {playerId} />
{/each}
