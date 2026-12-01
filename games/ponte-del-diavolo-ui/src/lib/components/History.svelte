<script lang="ts">
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    const session = getGameSession()

    let replaying = $state.raw<{ entryId: string; entries: HistoryEntry[] } | undefined>(undefined)
    const liveEntries = $derived(historyEntries(session.actions))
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

<div class="history h-full min-h-[300px] w-full overflow-auto rounded-lg p-2">
    {#if session.gameState.result && !session.isViewingHistory}
        <div class="divider">Game over</div>
    {/if}
    {#each entries as entry (entry.id)}
        <button
            type="button"
            class="entry"
            class:replaying={replaying?.entryId === entry.id}
            title="Replay on the board"
            onclick={() => replay(entry)}
            in:fade={{ duration: 200 }}
        >
            <svg
                class="mt-[3px] shrink-0 entry-icon {entry.kind === 'tiles' ||
                entry.kind === 'bridge'
                    ? entry.color
                    : ''}"
                class:none={entry.kind === 'call' || entry.kind === 'pass'}
                viewBox="-8 -8 16 16"
                width="15"
                height="15"
                aria-hidden="true"
            >
                {#if entry.kind === 'bridge'}
                    <path class="arch" d="M-7.5 5 L-7.5 2 Q0 -9 7.5 2 L7.5 5 L4.5 5 Q0 -3 -4.5 5 Z"
                    ></path>
                {:else}
                    <rect class="tile" x="-6.5" y="-6.5" width="13" height="13" rx="1.5"></rect>
                {/if}
            </svg>
            <span class="text-left text-[15px] leading-snug">
                <HistoryEntryLine {entry} />
            </span>
        </button>
    {:else}
        <div class="p-3 text-center italic text-(--ponte-ink-quiet)">No moves yet</div>
    {/each}
</div>

<style>
    /* Light like the player panels. */
    .history {
        background: var(--ponte-panel);
        color: var(--ponte-ink);
        box-shadow:
            inset 0 0 0 1px var(--ponte-panel-edge),
            var(--ponte-panel-shadow);
    }

    /* A tile in the placer's colour, a stone arch for a bridge; a swap takes light. */
    .entry-icon .tile {
        fill: var(--ponte-light-top);
        stroke: var(--ponte-light-edge);
        stroke-width: 1;
    }

    .entry-icon.red .tile {
        fill: var(--ponte-dark-top);
        stroke: var(--ponte-dark-edge);
    }

    .entry-icon .arch {
        fill: var(--ponte-bridge-icon);
    }

    .entry-icon.none {
        visibility: hidden;
    }

    .entry {
        display: flex;
        width: 100%;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 6px;
    }

    @media (hover: hover) {
        .entry:hover {
            background: var(--ponte-panel-hover);
        }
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
        color: var(--ponte-ink-quiet);
    }

    .divider::before,
    .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--ponte-panel-rule);
    }
</style>
