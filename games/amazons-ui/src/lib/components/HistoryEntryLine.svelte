<script lang="ts">
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import type { HistoryEntry } from '$lib/history/historyEntries.js'
    import { entrySegments } from '$lib/history/entryText.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { entry, brief = false }: { entry: HistoryEntry; brief?: boolean } = $props()

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }
</script>

{#if entry.kind === 'call'}
    <CalledGameDescription action={entry.action} />
{:else}<span
        ><span class="name">{nameOf(entry.playerId)}</span
        >{#each entrySegments(entry, brief) as segment, index (index)}{#if segment.kind === 'text'}{segment.text}{:else}<span
                    class="square">{segment.square}</span
                >{/if}{/each}</span
    >{/if}

<style>
    /* Squares in the archery targets' red, edged dark, as in the prompt. */
    .name {
        font-weight: 600;
    }

    .square {
        letter-spacing: 0.04em;
        color: #b3261e;
        text-shadow: 0 0 1px rgb(40 10 5 / 0.6);
    }
</style>
