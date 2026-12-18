<script lang="ts">
    import { fade } from 'svelte/transition'
    import { Color } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    const session = getGameSession()

    let replaying = $state.raw<{ entryId: string; entries: HistoryEntry[] } | undefined>(undefined)
    const liveEntries = $derived(historyEntries(session.actions, session.seating))
    const entries = $derived((replaying?.entries ?? liveEntries).toReversed())

    async function replay(entry: HistoryEntry) {
        if (replaying) return
        replaying = { entryId: entry.id, entries: liveEntries }
        try {
            await session.history.replayRange(entry.firstIndex, entry.lastIndex)
        } finally {
            replaying = undefined
        }
    }
</script>

{#snippet line(entry: HistoryEntry)}
    <span
        class="mt-[5px] size-[12px] shrink-0 rounded-full side-dot"
        class:stag={entry.kind !== 'call' && entry.side === Color.White}
        class:none={entry.kind === 'call'}
    ></span>
    <span class="text-left text-[15px] leading-snug">
        <HistoryEntryLine {entry} />
    </span>
{/snippet}

<div class="history h-full min-h-[300px] w-full overflow-auto rounded-lg p-2">
    {#if session.gameState.result && !session.isViewingHistory}
        <div class="divider">Game over</div>
    {/if}
    {#each entries as entry (entry.id)}
        <!-- Moves and pushes replay on the board; a called game is listed, not replayed. -->
        {#if entry.kind === 'move' || entry.kind === 'push'}
            <button
                type="button"
                class="entry replayable"
                class:replaying={replaying?.entryId === entry.id}
                title="Replay on the board"
                onclick={() => replay(entry)}
                in:fade={{ duration: 200 }}
            >
                {@render line(entry)}
            </button>
        {:else}
            <div class="entry" in:fade={{ duration: 200 }}>
                {@render line(entry)}
            </div>
        {/if}
    {:else}
        <div class="p-3 text-center italic text-(--kv-ink-quiet)">No moves yet</div>
    {/each}
</div>

<style>
    /* Light like the player panels, so either side's dot shows. */
    .history {
        background: var(--kv-panel);
        color: var(--kv-ink);
        box-shadow:
            inset 0 0 0 1px var(--kv-panel-edge),
            var(--kv-panel-shadow);
    }

    /* The side that moved, in its banner's colours: the Dragon's black ringed in its red. */
    .side-dot {
        background: var(--kv-dragon-field);
        box-shadow: inset 0 0 0 1.5px var(--kv-dragon-edge);
    }

    .side-dot.stag {
        background: var(--kv-stag-field);
        box-shadow: inset 0 0 0 1px #5b5446;
    }

    .side-dot.none {
        visibility: hidden;
    }

    .entry {
        display: flex;
        width: 100%;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 6px;
    }

    .entry.replayable:hover {
        background: var(--kv-panel-hover);
    }

    .entry.replaying {
        background: rgb(242 193 78 / 0.18);
    }

    .divider {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 6px 4px 10px;
        font-size: 11px;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--kv-ink-quiet);
    }

    .divider::before,
    .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--kv-panel-rule);
    }
</style>
