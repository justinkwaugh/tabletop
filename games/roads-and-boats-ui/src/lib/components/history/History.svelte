<script lang="ts">
    import { fade } from 'svelte/transition'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import EntryLine from './EntryLine.svelte'

    const session = getGameSession()

    // The newest first, down to where a turn began.
    const turns = $derived.by(() => {
        const told: { turn?: number; entries: HistoryEntry[] }[] = [{ entries: [] }]
        for (const entry of historyEntries(session.actions)) {
            if (entry.kind === 'turn') told.push({ turn: entry.turn, entries: [] })
            else told[told.length - 1].entries.unshift(entry)
        }
        return told
            .filter(({ turn, entries }) => turn !== undefined || entries.length > 0)
            .toReversed()
    })
</script>

<div class="history">
    {#each turns as { turn, entries } (turn ?? 'setup')}
        <section>
            <h3>{turn === undefined ? 'Setup' : `Turn ${turn}`}</h3>
            {#each entries as entry (entry.id)}
                <div class="one" in:fade={{ duration: 200 }}><EntryLine {entry} /></div>
            {/each}
        </section>
    {:else}
        <p>Nothing has happened yet</p>
    {/each}
</div>

<style>
    .history {
        height: 100%;
        min-height: 300px;
        overflow: auto;
        font-size: 16px;
        line-height: 1.25;
        background: var(--rb-paper);
        scrollbar-width: thin;
        scrollbar-color: var(--rb-board-low) transparent;
    }

    h3 {
        position: sticky;
        top: 0;
        z-index: 1;
        margin: 0;
        padding: 6px 12px 5px;
        border-block: 2.5px solid var(--rb-ink);
        font: 900 20px/1 var(--rb-cut);
        background: var(--rb-board);
    }

    section:first-child h3 {
        border-top: 0;
    }

    .one {
        padding: 10px 12px 11px;
    }

    .one + .one {
        border-top: 1.5px solid var(--rb-board-low);
    }

    p {
        padding: 16px 0;
        text-align: center;
        color: var(--rb-quiet);
    }
</style>
