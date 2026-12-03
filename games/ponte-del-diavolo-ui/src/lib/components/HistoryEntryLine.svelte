<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { Color } from '@tabletop/common'
    import type { TileColor } from '@tabletop/ponte-del-diavolo'
    import type { HistoryEntry } from '$lib/history/historyEntries.js'
    import { entrySegments } from '$lib/history/entryText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import IslandIcon from './IslandIcon.svelte'

    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }
</script>

<!-- The action banner names a side by its colour in the shown state, as the board draws it,
     which keeps the line short whatever the players are called. The swapper is named by the
     colour they gave up: red, the side that may swap. -->
{#snippet who(playerId: string, color: TileColor)}{#if brief}<span class="ponte-side {color} side"
            >{color === Color.White ? 'White' : 'Red'}</span
        >{:else}<span class="font-semibold">{nameOf(playerId)}</span>{/if}{/snippet}

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else}<span
        >{@render who(
            entry.playerId,
            entry.kind === 'swap' ? Color.Red : session.colorOf(entry.playerId)
        )}{#each entrySegments(entry, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'player'}{@render who(
                    segment.playerId,
                    session.colorOf(segment.playerId)
                )}{:else if segment.kind === 'islands'}<span
                    class="islands"
                    title={segment.count === 1 ? 'an island' : `${segment.count} islands`}
                    >{#each { length: segment.count }, at (at)}<IslandIcon
                            color={entry.kind === 'tiles'
                                ? entry.color
                                : session.colorOf(entry.playerId)}
                            tile={10}
                        />{/each}<span class="sr-only"
                        >, {segment.count === 1 ? 'an island' : `${segment.count} islands`}</span
                    ></span
                >{:else}<span class="square">{segment.square}</span>{/if}{/each}</span
    >{/if}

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

    .square {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
    }
</style>
