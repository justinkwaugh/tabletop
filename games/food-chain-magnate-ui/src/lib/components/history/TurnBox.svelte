<script lang="ts">
    import { entryId, type BlockEntry } from '$lib/utils/history.js'
    import ChainBand from './ChainBand.svelte'
    import HistoryEntry from './HistoryEntry.svelte'

    let { playerId, entries }: { playerId: string; entries: BlockEntry[] } = $props()
</script>

<div class="turn">
    <ChainBand playerIds={[playerId]} />
    {#each entries as entry (entryId(entry))}
        <HistoryEntry {entry} inTurn />
    {/each}
</div>

<style>
    .turn {
        display: flex;
        flex-direction: column;
        margin: 4px 0 6px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 7px;
        background: var(--fc-paper);
        color: var(--fc-ink);
        overflow: hidden;
        text-align: left;
    }
    .turn > :global(.line + .line) {
        border-top: 1px dashed var(--fc-paper-edge);
    }
</style>
