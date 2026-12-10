<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { DRAWN, endingOf } from '$lib/history/ending.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const ending = $derived.by(() => {
        if (session.gameCall) return undefined
        const ending = endingOf(session.gameState)
        if (ending.kind === 'drawn') return DRAWN[ending.reason]
        return ending.winnerId === session.myPlayer?.id
            ? 'You win'
            : `${session.getPlayerName(ending.winnerId)} wins`
    })
</script>

<div class="ending">
    {#if session.gameCall}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <span class="winner">{ending}</span>
    {/if}
</div>

<style>
    .ending {
        display: flex;
        justify-content: center;
        min-width: 0;
        max-width: 100%;
    }

    .winner {
        font-size: 20px;
        font-weight: 600;
        letter-spacing: 0.06em;
        white-space: nowrap;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
