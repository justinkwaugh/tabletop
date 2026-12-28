<script lang="ts">
    import { fade } from 'svelte/transition'
    import { MODULE_NAMES } from '@tabletop/roads-and-boats'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import EntryLine from './EntryLine.svelte'

    const session = getGameSession()
    const { scenario, modules } = $derived(session.gameState)

    const turns = $derived.by(() => {
        const told: { turn?: number; entries: HistoryEntry[] }[] = [{ entries: [] }]
        for (const entry of historyEntries(session.actions)) {
            if (entry.kind === 'turn') told.push({ turn: entry.turn, entries: [] })
            else told[told.length - 1].entries.push(entry)
        }
        return told
    })
</script>

<!-- Laid out from the bottom, the box opens at the latest entry and stays with it. -->
<div class="history">
    <div>
        {#each turns as { turn, entries } (turn ?? 'setup')}
            <section>
                <h3>{turn === undefined ? 'Setup' : `Turn ${turn}`}</h3>
                {#if turn === undefined}
                    <div class="one">
                        <div>{scenario ? `Map: ${scenario.name}` : 'Random map'}</div>
                        {#if modules.length > 0}<div>
                                {modules.length === 1 ? 'Module' : 'Modules'}: {modules
                                    .map((module) => MODULE_NAMES[module])
                                    .join(', ')}
                            </div>{/if}
                    </div>
                {/if}
                {#each entries as entry (entry.id)}
                    <div class="one" in:fade={{ duration: 200 }}><EntryLine {entry} /></div>
                {/each}
            </section>
        {/each}
    </div>
</div>

<style>
    .history {
        display: flex;
        flex-direction: column-reverse;
        height: 100%;
        min-height: 300px;
        overflow: auto;
        font-size: 16px;
        line-height: 1.25;
        background: var(--rb-paper);
        scrollbar-width: thin;
        scrollbar-color: var(--rb-board-low) transparent;
    }

    .history > div {
        margin-bottom: auto;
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
</style>
