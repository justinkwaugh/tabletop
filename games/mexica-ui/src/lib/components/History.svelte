<script lang="ts">
    import { fade } from 'svelte/transition'
    import { tokenSize } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { deedsOf } from '$lib/history/deeds.js'
    import { plain, turnSegments, withdrawnText } from '$lib/history/entryText.js'
    import {
        historyEntries,
        pointsByPlayer,
        type HistoryEntry
    } from '$lib/history/historyEntries.js'
    import DistrictIcon from './DistrictIcon.svelte'
    import HistoryDeeds from './HistoryDeeds.svelte'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import PilliIcon from './PilliIcon.svelte'
    import SourceIcon from './SourceIcon.svelte'

    const session = getGameSession()
    const nameOf = (playerId: string) => session.nameOf(playerId)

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

    // What the pictures show, in words.
    function described(entry: HistoryEntry): string | undefined {
        if (entry.kind === 'turn')
            return nameOf(entry.playerId) + plain(turnSegments(entry), nameOf)
        if (entry.kind === 'withdrawn') return withdrawnText(entry.tokenIds.map(tokenSize))
        return undefined
    }
</script>

{#snippet figure(playerId: string)}
    <span class="figure"><PilliIcon fill={session.playerFill(playerId)} size={34} /></span>
{/snippet}

{#snippet player(playerId: string)}
    <PilliIcon fill={session.playerFill(playerId)} size={26} />
    <span class="who">{nameOf(playerId)}</span>
{/snippet}

<div class="history h-full min-h-[300px] w-full overflow-auto">
    {#each entries as entry (entry.id)}
        <button
            type="button"
            class="entry {entry.kind}"
            class:replaying={replaying?.entryId === entry.id}
            title="Replay on the board"
            aria-label={described(entry)}
            onclick={() => replay(entry)}
            in:fade={{ duration: 200 }}
        >
            {#if entry.kind === 'turn'}
                {@render figure(entry.playerId)}
                <span class="told">
                    <b>{nameOf(entry.playerId)}</b>
                    {#if entry.steps.length > 0}
                        <HistoryDeeds deeds={deedsOf(entry.steps)} playerId={entry.playerId} />
                    {:else}
                        <span class="quiet">took no action</span>
                    {/if}
                </span>
            {:else if entry.kind === 'start'}
                <span class="heading">Started at the palace</span>
                <span class="players">
                    {#each entry.playerIds as playerId, index (playerId)}
                        <b>{index + 1}</b>
                        {@render player(playerId)}
                    {/each}
                </span>
            {:else if entry.kind === 'withdrawn'}
                <span class="emblem"><SourceIcon source="palace" size={26} /></span>
                <span class="told">
                    <b>The Emperor</b>
                    <span class="tokens"
                        >Withdrew {#each entry.tokenIds as tokenId (tokenId)}<DistrictIcon
                                {tokenId}
                                size={29}
                            />{/each}</span
                    >
                    <span class="quiet"
                        >{entry.tokenIds.length === 1 ? 'It' : 'They'} can no longer be founded</span
                    >
                </span>
            {:else if entry.kind === 'scoring'}
                {@const totals = pointsByPlayer(entry)}
                <span class="heading">{entry.period === 1 ? 'First scoring' : 'Final scoring'}</span
                >
                <span class="players">
                    {#each totals as { playerId, points } (playerId)}
                        <b>+{points}</b>
                        {@render player(playerId)}
                    {:else}
                        <span class="quiet">Nobody scored</span>
                    {/each}
                </span>
            {:else}
                <span class="told"><HistoryEntryLine {entry} /></span>
            {/if}
        </button>
    {:else}
        <div class="p-3 text-center italic text-(--mx-ink-quiet)">No moves yet</div>
    {/each}
</div>

<style>
    .history {
        padding: 5px;
        border: 5px solid var(--mx-brick);
        border-radius: 5px;
        font-size: 16.5px;
        font-variant-numeric: lining-nums;
        line-height: 1.25;
        color: var(--mx-ink);
        background: var(--mx-plaster) var(--mx-plaster-image) 0 0 / 320px;
    }

    .entry {
        display: flex;
        width: 100%;
        gap: 8px;
        padding: 6px 6px 5px;
        border-radius: 6px;
        text-align: left;
    }

    @media (hover: hover) {
        .entry:hover {
            background: var(--mx-panel-hover);
        }
    }

    .entry.replaying {
        background: rgb(242 193 78 / 0.18);
    }

    .figure,
    .emblem {
        flex: none;
        width: 34px;
    }

    .emblem {
        padding: 3px 0 0 4px;
    }

    .told {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .turn .told {
        padding-top: 4px;
    }

    .quiet {
        color: var(--mx-ink-quiet);
    }

    .tokens {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 5px;
        min-height: 31px;
    }

    /* The start and the scorings divide the turns. */
    .start,
    .scoring {
        flex-direction: column;
        gap: 5px;
        padding: 10px 6px 12px;
    }

    .heading {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        font-family: var(--mx-display);
        font-size: 18px;
    }

    .heading::before,
    .heading::after {
        content: '';
        flex: 1;
        height: 1.5px;
        background: var(--mx-panel-rule);
    }

    .players {
        display: grid;
        grid-template-columns: auto auto 1fr;
        align-items: center;
        gap: 2px 6px;
        padding-left: 4px;
    }

    .players b {
        text-align: right;
        font-variant-numeric: tabular-nums lining-nums;
    }

    .players .quiet {
        grid-column: 1 / -1;
    }

    .who {
        min-width: 0;
        overflow-wrap: anywhere;
    }
</style>
