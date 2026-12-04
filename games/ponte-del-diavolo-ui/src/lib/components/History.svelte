<script lang="ts">
    import { fade } from 'svelte/transition'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries, type HistoryEntry } from '$lib/history/historyEntries.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { tileIconName, tileIconSize } from '$lib/board/tileIcon.js'
    import { LIGHT } from '@tabletop/ponte-del-diavolo'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    const session = getGameSession()

    // The pieces as the cards draw them: a tile in the placer's colour, traced in a fine dark
    // line so a white tile shows, and a stone arch for a bridge. A swap takes white, so it shows
    // a white tile. A tile is 16px wide; its picture spills over by the line's margin.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
    const TILE_ICON = tileIconSize(16)
    function lookOf(entry: HistoryEntry): string | undefined {
        switch (entry.kind) {
            case 'tiles':
                return LOOK_URLS[tileIconName(entry.color, 0)]
            case 'bridge':
                return BRIDGE_LOOK
            case 'swap':
                return LOOK_URLS[tileIconName(LIGHT, 0)]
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
            <span
                class="icon"
                style:--icon="{TILE_ICON.width}px"
                style:--icon-margin="{TILE_ICON.margin}px"
                aria-hidden="true"
            >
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

    .icon .tile {
        width: var(--icon);
        height: var(--icon);
        max-width: none;
        margin: var(--icon-margin);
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
