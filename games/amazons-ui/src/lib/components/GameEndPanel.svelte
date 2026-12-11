<script lang="ts">
    import { assertExists, Color } from '@tabletop/common'
    import { EndReason } from '@tabletop/amazons'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const winner = $derived.by(() => {
        const [first] = session.gameState.winningPlayerIds
        assertExists(first, 'An ended game of Amazons names its winner')
        return first
    })

    const REASONS: Record<EndReason, (loser: string) => string> = {
        [EndReason.Blocked]: (loser) => `${loser} cannot move`,
        [EndReason.Sealed]: () => {
            const territory = session.gameState.board.territory()
            return `sealed off, ${territory[Color.White]} to ${territory[Color.Black]}`
        }
    }

    const reason = $derived.by(() => {
        if (session.gameCall) return undefined
        const loser = session.gameState.opponentOf(winner)
        const name = loser === session.myPlayer?.id ? 'you' : session.getPlayerName(loser)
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
        color: var(--amazons-ink);
    }

    .reason {
        font-size: 15px;
        white-space: nowrap;
        color: var(--amazons-ink-quiet);
    }
</style>
