<script lang="ts">
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    const session = getGameSession()

    // The pieces as the cards draw them: a tile in the placer's colour, a stone arch for a bridge.
    // A swap takes white, so it shows a white tile.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
    function lookOf(entry: HistoryEntry): string | undefined {
        switch (entry.kind) {
            case 'tiles':
                return LOOK_URLS[`tile-${entry.color}-0-tilt0`]
            case 'bridge':
                return BRIDGE_LOOK
            case 'swap':
                return LOOK_URLS['tile-white-0-tilt0']
            default:
                return undefined
        }
    }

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
        {@const look = lookOf(entry)}
        <button
            type="button"
            class="entry"
            class:replaying={replaying?.entryId === entry.id}
            title="Replay on the board"
            onclick={() => replay(entry)}
            in:fade={{ duration: 200 }}
        >
            <span class="icon" aria-hidden="true">
                {#if look}<img
                        class:bridge={entry.kind === 'bridge'}
                        class:tile={entry.kind !== 'bridge'}
                        src={look}
                        alt=""
                    />{/if}
            </span>
            <span class="grow text-left text-[15px] leading-snug">
                <HistoryEntryLine {entry} />
            </span>
            {#if (entry.kind === 'tiles' || entry.kind === 'bridge') && entry.gained > 0}
                <span class="gained" title="points gained"
                    >+{entry.gained}<span class="sr-only">
                        {entry.gained === 1 ? 'point' : 'points'}</span
                    ></span
                >
            {/if}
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

    .icon {
        flex: none;
        display: flex;
        justify-content: center;
        width: 24px;
        padding-top: 2px;
    }

    /* Each tile traced in a fine dark line, as the islands are, so a white tile shows. */
    .icon .tile {
        width: 16px;
        height: 16px;
        filter: drop-shadow(0 0 0.6px rgb(40 36 28 / 0.9))
            drop-shadow(0 0 0.3px rgb(40 36 28 / 0.9));
    }

    .icon .bridge {
        align-self: flex-start;
        width: 24px;
        margin-top: 2px;
    }

    /* The points a turn gained, in a column at the right; the cards hold the totals. */
    .gained {
        flex: none;
        font-size: 15px;
        line-height: 1.375;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--ponte-gain);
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
