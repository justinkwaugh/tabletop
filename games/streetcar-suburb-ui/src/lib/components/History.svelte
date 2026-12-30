<script lang="ts">
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { lineColors } from '$lib/board/palette.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    // A replay plays on the board, which the table may have to turn to; it holds a moment first.
    let { onreplay }: { onreplay: () => void } = $props()

    const session = getGameSession()

    let replaying = $state.raw<{ entryId: string; entries: HistoryEntry[] } | undefined>(undefined)
    const liveEntries = $derived(historyEntries(session.actions))
    const entries = $derived((replaying?.entries ?? liveEntries).toReversed())

    async function replay(entry: HistoryEntry) {
        if (replaying) return
        replaying = { entryId: entry.id, entries: liveEntries }
        onreplay()
        try {
            await session.history.replayRange(entry.firstIndex, entry.lastIndex)
        } finally {
            replaying = undefined
        }
    }

    function dotColor(entry: HistoryEntry): string | undefined {
        if (entry.kind !== 'turn') return undefined
        return lineColors(session.colorOf(entry.playerId)).line
    }
</script>

{#snippet line(entry: HistoryEntry)}
    {@const color = dotColor(entry)}
    <span
        class="line-dot mt-[6px] shrink-0"
        class:none={color === undefined}
        style:background={color}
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
        {#if entry.kind === 'turn'}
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
        <div class="p-3 text-center italic text-(--sc-ink-quiet)">No moves yet</div>
    {/each}
</div>

<style>
    .history {
        background: var(--sc-panel);
        box-shadow: var(--sc-panel-shadow);
        color: var(--sc-ink);
    }

    .line-dot {
        width: 14px;
        height: 5px;
        border-radius: 3px;
        box-shadow: 0 0 0 1px rgb(0 0 0 / 0.35);
    }

    .line-dot.none {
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
        .entry.replayable:hover {
            background: var(--sc-panel-hover);
        }
    }

    .entry.replaying {
        background: var(--sc-panel-active);
    }

    .divider {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 6px 4px 10px;
        font-size: 11px;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--sc-ink-quiet);
    }

    .divider::before,
    .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--sc-panel-rule);
    }
</style>
