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
            <span><b>{session.getPlayerName(playerId)}</b>{words}</span>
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
        flex: none;
        align-items: center;
        gap: 8px;
        font-size: 15px;
        line-height: 1.1;
    }

    .player b {
        display: block;
        font-weight: 800;
    }

    :global(.rb-column) .waiting {
        flex-wrap: wrap;
        gap: 8px 16px;
        padding: 3px 5px;
        overflow: visible;
    }
</style>
