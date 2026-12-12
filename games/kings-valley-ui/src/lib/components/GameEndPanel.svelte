<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import { EndReason } from '@tabletop/kings-valley'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const winner = $derived.by(() => {
        const [first] = session.gameState.winningPlayerIds
        assertExists(first, "An ended game of King's Valley names its winner")
        return first
    })

    const REASONS: Record<EndReason, (loser: string) => string> = {
        [EndReason.Valley]: () => 'the king rests in the valley',
        [EndReason.Trapped]: (loser) => `${loser} king is trapped`
    }

    const reason = $derived.by(() => {
        if (session.gameCall) return undefined
        const loser = session.gameState.opponentOf(winner)
        const name = loser === session.myPlayer?.id ? 'your' : `${session.getPlayerName(loser)}'s`
        return REASONS[session.gameState.endReason()](name)
    })
</script>

<div class="ending">
    {#if session.gameCall}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <span class="winner">
            {winner === session.myPlayer?.id ? 'You win' : `${session.getPlayerName(winner)} wins`}
        </span>
        <span class="reason">{reason}</span>
    {/if}
</div>

<style>
    .ending {
        display: flex;
        align-items: baseline;
        justify-content: center;
        gap: 10px;
        min-width: 0;
        max-width: 100%;
    }

    .winner {
        font-size: 20px;
        font-weight: 600;
        letter-spacing: 0.06em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--kv-ink);
    }

    .reason {
        font-size: 15px;
        white-space: nowrap;
        color: var(--kv-ink-quiet);
    }
</style>
