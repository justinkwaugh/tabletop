<script lang="ts">
    import { entryId, type ChapterRow } from '$lib/utils/history.js'
    import HistoryEntry from './HistoryEntry.svelte'
    import TurnBox from './TurnBox.svelte'

    let { row }: { row: ChapterRow } = $props()
</script>

{#if row.playerId}
    <TurnBox playerId={row.playerId} entries={row.entries} />
{:else}
    {#each row.entries as entry (entryId(entry))}
        <HistoryEntry {entry} />
    {/each}
{/if}
