<script lang="ts">
    import { fade } from 'svelte/transition'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import EntryLine from './EntryLine.svelte'

    const session = getGameSession()

    const rounds = $derived.by(() => {
        const told: { heading?: HistoryEntry; entries: HistoryEntry[] }[] = [{ entries: [] }]
        for (const entry of historyEntries(session.actions)) {
            if (entry.kind === 'round') told.push({ heading: entry, entries: [] })
            else told[told.length - 1].entries.unshift(entry)
        }
        return told
            .filter(({ heading, entries }) => heading !== undefined || entries.length > 0)
            .toReversed()
    })
</script>

<div class="history">
    {#each rounds as { heading, entries } (heading?.id ?? 'founding')}
        {#if heading}<div class="round"><EntryLine entry={heading} onTable /></div>{/if}
        {#each entries as entry (entry.id)}
            <div class="entry" in:fade={{ duration: 200 }}><EntryLine {entry} /></div>
        {/each}
    {:else}
        <p class="none">Nothing has happened yet</p>
    {/each}
</div>

<style>
    .history {
        height: 100%;
        min-height: 300px;
        padding: 4px 12px;
        overflow: auto;
        border: 1px solid #17120d;
        font-size: 15.5px;
        line-height: 1.3;
        color: var(--aq-ink);
        background: var(--aq-paper);
        scrollbar-width: thin;
        scrollbar-color: var(--aq-rule) transparent;
    }

    .entry {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 9px 0 10px;
        border-bottom: 1px solid var(--aq-rule);
    }

    .entry:has(+ .round),
    .entry:last-child {
        border-bottom: 0;
    }

    .round {
        position: sticky;
        top: -4px;
        margin: 0 -12px;
        padding: 4px 12px 5px;
        font-size: 17px;
        color: var(--aq-paper-bright);
        background: var(--aq-table);
    }

    .none {
        padding: 16px 0;
        text-align: center;
        color: var(--aq-ink-quiet);
    }
</style>
