<script lang="ts">
    import { fade } from 'svelte/transition'
    import { Color } from '@tabletop/common'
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

{#snippet line(entry: HistoryEntry)}
    <span
        class="mt-[5px] size-[12px] shrink-0 rounded-full side-dot"
        class:white={(entry.kind === 'turn' || entry.kind === 'shot') &&
            entry.color === Color.White}
        class:none={entry.kind === 'call' || entry.kind === 'swap'}
    ></span>
    <span class="line text-left text-[16px] leading-snug">
        <HistoryEntryLine {entry} />
    </span>
{/snippet}

<div class="history amazons-stone h-full min-h-[300px] w-full overflow-auto rounded p-2">
    {#if session.gameState.result && !session.isViewingHistory}
        <div class="divider">Game over</div>
    {/if}
    {#each entries as entry (entry.id)}
        <!-- Only moves and shots show on the board; a swap or a called game is listed, not
             replayed. -->
        {#if entry.kind === 'turn' || entry.kind === 'shot'}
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
        <div class="none-yet p-3 text-center text-(--amazons-ink-quiet)">No moves yet</div>
    {/each}
</div>

<style>
    /* The side that moved: a bead of its stone, ringed in gold. */
    .side-dot {
        background: radial-gradient(circle at 35% 30%, #55555c, #0c0c0e 70%);
        box-shadow: 0 0 0 1.5px var(--amazons-gold);
    }

    .side-dot.white {
        background: radial-gradient(circle at 35% 30%, #ffffff, #d8d2c2 75%);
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
        background: rgb(60 45 20 / 0.08);
    }

    .entry.replaying {
        background: rgb(242 193 78 / 0.18);
    }

    .line,
    .none-yet {
        font-family: var(--amazons-inscription);
        letter-spacing: 0.03em;
    }

    .divider {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 6px 4px 10px;
        font-family: var(--amazons-inscription);
        font-size: 13px;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--amazons-ink-quiet);
    }

    .divider::before,
    .divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: rgb(60 45 20 / 0.3);
    }
</style>
