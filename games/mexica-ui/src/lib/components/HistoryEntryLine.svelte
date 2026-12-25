<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import { tokenSize } from '@tabletop/mexica'
    import {
        pointsByPlayer,
        type HistoryEntry,
        type StartEntry
    } from '$lib/history/historyEntries.js'
    import { costWords, turnEnding, turnSegments, withdrawnText } from '$lib/history/entryText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import MaskIcon from './MaskIcon.svelte'

    let {
        entry,
        named = true,
        letters
    }: {
        entry: HistoryEntry
        // Whether a turn says whose it is, or opens on what was done.
        named?: boolean
        // The room for a turn, which then tells its last actions where the whole is longer.
        letters?: number
    } = $props()

    const session = getGameSession()
    const nameOf = (playerId: string) => session.nameOf(playerId)

    function latestStarter({ playerIds }: StartEntry): string {
        const playerId = playerIds.at(-1)
        assertExists(playerId, 'A start entry holds whoever started')
        return playerId
    }
</script>

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else if entry.kind === 'start'}<span class:unnamed={!named}
        >{#if named}<span class="font-semibold">{nameOf(latestStarter(entry))}</span
            >{/if}{' started at the palace'}</span
    >{:else if entry.kind === 'turn'}<span class:unnamed={!named}
        >{#if named}<span class="font-semibold">{nameOf(entry.playerId)}</span
            >{/if}{#each letters === undefined ? turnSegments(entry) : turnEnding(entry, letters, nameOf) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'player'}<span
                    class="font-semibold">{nameOf(segment.playerId)}</span
                >{:else}<span class="cost" role="img" aria-label={costWords(segment.points)}
                    >{segment.points}<span class="mask"><MaskIcon size={18} /></span></span
                >{/if}{/each}</span
    >{:else if entry.kind === 'withdrawn'}<span
        >{withdrawnText(entry.tokenIds.map((id) => tokenSize(id)))}</span
    >{:else}{@const totals = pointsByPlayer(entry)}<span
        ><span class="font-semibold">{entry.period === 1 ? 'First scoring' : 'Final scoring'}</span
        >{#each totals as { playerId, points }, index (playerId)}{index === 0 ? ': ' : ', '}{nameOf(
                playerId
            )}
            +{points}{:else}: nobody scored{/each}</span
    >{/if}

<style>
    .unnamed {
        display: inline-block;
    }

    .unnamed::first-letter {
        text-transform: uppercase;
    }

    .cost {
        white-space: nowrap;
    }

    .mask {
        display: inline-block;
        margin-left: 2px;
        vertical-align: -3px;
    }
</style>
