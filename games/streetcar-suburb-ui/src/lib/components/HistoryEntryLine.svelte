<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import type { HistoryEntry } from '$lib/history/historyEntries.js'
    import { entrySegments } from '$lib/history/entryText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PieceGlyph from './PieceGlyph.svelte'

    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }
</script>

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else}<span
        ><span class="font-semibold">{nameOf(entry.playerId)}</span
        >{#each entrySegments(entry.steps, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else if segment.kind === 'place'}<span
                    class="place">{segment.text}</span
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
</style>
