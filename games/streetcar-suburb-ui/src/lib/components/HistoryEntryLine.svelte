<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import type { HistoryEntry } from '$lib/history/historyEntries.js'
    import { entrySegments } from '$lib/history/entryText.js'
    import { lineColors } from '$lib/board/palette.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PieceGlyph from './PieceGlyph.svelte'

    let {
        entry,
        brief = false,
        named = true
    }: {
        entry: HistoryEntry
        brief?: boolean
        // Whether a turn says whose it is, or opens on what was done.
        named?: boolean
    } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }
</script>

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else}{@const line = lineColors(session.colorOf(entry.playerId))}<span class:unnamed={!named}
        >{#if named}<span class="font-semibold">{nameOf(entry.playerId)}</span
            >{/if}{#each entrySegments(entry.steps, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'place'}<span
                    class="place">{segment.text}</span
                >{:else if segment.kind === 'lane'}<svg
                    class="lane"
                    viewBox="0 0 22 10"
                    role="img"
                    aria-label="a line"
                    ><path d="M2 8 L8 2 L14 8 L20 2" stroke={line.dark} stroke-width="4.4"
                    ></path><path d="M2 8 L8 2 L14 8 L20 2" stroke={line.line} stroke-width="3"
                    ></path></svg
                >{:else if segment.kind === 'house'}<PieceGlyph
                    color={segment.color}
                />{:else}<PieceGlyph
                    color={segment.color}
                    height={segment.height}
                />{/if}{/each}</span
    >{/if}

<style>
    .place {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
    }

    .lane {
        display: inline-block;
        width: 20px;
        height: 9px;
        vertical-align: 0;
        overflow: visible;
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .unnamed {
        display: inline-block;
    }

    .unnamed::first-letter {
        text-transform: uppercase;
    }
</style>
