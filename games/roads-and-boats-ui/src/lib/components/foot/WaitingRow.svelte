<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { waitingLines } from '$lib/words/prompts.js'
    import Home from '../ui/Home.svelte'

    const session = getGameSession()
    const waiting = $derived(waitingLines(session))
</script>

<div class="waiting">
    {#each waiting as { playerId, words } (playerId)}
        <span class="player">
            <Home {playerId} size={28} />
            <span class="says"><b>{session.getPlayerName(playerId)}</b>{words}</span>
        </span>
    {/each}
</div>

<style>
    .waiting {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 14px;
        min-width: 0;
        min-height: 44px;
        padding: 0 5px;
        overflow-x: auto;
        scrollbar-width: none;
    }

    .player {
        display: flex;
        flex: 0 1 auto;
        align-items: center;
        gap: 8px;
        min-width: 124px;
        font-size: 15px;
        line-height: 1.1;
    }

    .says {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .player b {
        display: block;
        overflow: hidden;
        font-weight: 800;
        text-overflow: ellipsis;
    }

    :global(.rb-column) .waiting {
        flex-basis: auto;
        flex-wrap: wrap;
        gap: 8px 16px;
        padding: 3px 5px;
        overflow: visible;
    }
</style>
