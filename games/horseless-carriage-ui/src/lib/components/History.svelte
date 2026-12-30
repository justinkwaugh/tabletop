<script lang="ts">
    import { fade } from 'svelte/transition'
    import EntrySlip from '$lib/history/EntrySlip.svelte'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The years from the latest back, and in each its steps from the latest back.
    const session = getGameSession()

    const years = $derived.by(() => {
        const told: { year: number; entries: HistoryEntry[] }[] = [{ year: 0, entries: [] }]
        for (const entry of historyEntries(session.actions)) {
            if (entry.kind === 'year') told.push({ year: entry.year, entries: [] })
            else told[told.length - 1].entries.unshift(entry)
        }
        return told.filter(({ year, entries }) => year > 0 || entries.length > 0).toReversed()
    })
</script>

<div class="history">
    {#each years as { year, entries } (year)}
        <section>
            <h3>{year === 0 ? 'Setup' : `Year ${year}`}</h3>
            {#each entries as entry (entry.id)}
                <div in:fade={{ duration: 200 }}><EntrySlip {entry} /></div>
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
        padding: 0 11px;
        overflow: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--hc-belt-line) transparent;
    }

    section {
        display: flex;
        flex-direction: column;
        gap: 9px;
        padding-bottom: 14px;
    }

    /* Stays on top for as long as its year is in view. */
    h3 {
        position: sticky;
        z-index: 1;
        top: 0;
        display: flex;
        gap: 12px;
        align-items: center;
        margin: 0 -11px;
        padding: 8px 12px 9px;
        font-family: var(--hc-display);
        font-size: 21px;
        font-weight: 400;
        line-height: 1;
        color: var(--hc-on-belt);
        background: var(--hc-belt);
    }

    h3::after {
        flex: 1;
        height: 3px;
        background: var(--hc-belt-line);
        content: '';
    }

    p {
        padding: 24px 0;
        text-align: center;
        color: var(--hc-on-belt-quiet);
    }
</style>
