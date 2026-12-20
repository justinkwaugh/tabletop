<script lang="ts">
    import PlayerTitlePage from '$lib/components/PlayerTitlePage.svelte'
    import VisitorTitlePage from '$lib/components/VisitorTitlePage.svelte'

    let { data } = $props()
</script>

{#if data.view === 'player'}
    {#key data.title.info.id}
        <PlayerTitlePage title={data.title} />
    {/key}
{:else}
    {#key data.entry.id}
        <VisitorTitlePage title={data.entry} />
    {/key}
{/if}
