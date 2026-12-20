<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { Color } from '@tabletop/common'
    import type { TileColor } from '@tabletop/ponte-del-diavolo'
    import type { HistoryEntry } from '$lib/history/historyEntries.js'
    import {
        entrySegments,
        forcedPassSegments,
        islandWords,
        type Segment
    } from '$lib/history/entryText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import IslandIcon from './IslandIcon.svelte'

    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }
</script>

<!-- The history panel puts each forced pass on a line of its own under the turn.
     The action banner names a side by its colour in the shown state, as the board draws it,
     which keeps the line short whatever the players are called. The swapper is named by the
     colour they gave up: red, the side that may swap. -->
{#snippet who(playerId: string, color: TileColor)}{#if brief}<span class="ponte-side {color} side"
            >{color === Color.White ? 'White' : 'Red'}</span
        >{:else}<span class="font-semibold">{nameOf(playerId)}</span>{/if}{/snippet}

{#snippet squares(segment: Extract<Segment, { kind: 'squares' }>, color: TileColor)}<span
        class="whitespace-nowrap"
        >{#each segment.squares as square, at (at)}{#if at > 0}{segment.joint}{/if}<span
                class="square">{square}</span
            >{/each}{#if segment.islands > 0}<span
                class="islands"
                title={islandWords(segment.islands)}
                >{#each { length: segment.islands }, at (at)}<IslandIcon
                        {color}
                        tile={10}
                    />{/each}<span class="sr-only">, {islandWords(segment.islands)}</span></span
            >{/if}</span
    >{/snippet}

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else}<span
        >{@render who(
            entry.playerId,
            entry.kind === 'swap' ? Color.Red : session.colorOf(entry.playerId)
        )}{#each entrySegments(entry, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'player'}{@render who(
                    segment.playerId,
                    session.colorOf(segment.playerId)
                )}{:else}{@render squares(
                    segment,
                    entry.kind === 'tiles' ? entry.color : session.colorOf(entry.playerId)
                )}{/if}{/each}</span
    >{#if !brief}{#each entry.passedPlayerIds as playerId (playerId)}<span class="passed"
                >{#each forcedPassSegments(playerId) as segment, index (index)}{#if segment.kind === 'player'}{@render who(
                            segment.playerId,
                            session.colorOf(segment.playerId)
                        )}{:else if segment.kind === 'text'}{segment.text}{/if}{/each}</span
            >{/each}{/if}{/if}

<style>
    .side {
        padding: 0 6px;
        border-radius: 5px;
        font-weight: 600;
    }

    /* The islands a turn made, drawn as on the cards, set off from the squares. */
    .islands {
        display: inline-flex;
        gap: 3px;
        margin-left: 8px;
        vertical-align: middle;
    }

    /* A forced pass, on a quieter line of its own under the turn that left no move. */
    .passed {
        display: block;
        font-size: 13px;
        color: var(--ponte-ink-quiet);
    }

    .passed :global(.font-semibold) {
        color: var(--ponte-ink);
    }

    .square {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
    }
</style>
