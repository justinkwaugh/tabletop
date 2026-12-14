<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { EndReason } from '@tabletop/volo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const winners = $derived(session.gameState.winningPlayerIds)

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }

    // Worded for the winner: "your" when that is you, "their" otherwise.
    function reasonFor(endReason: EndReason, winnerIsMe: boolean): string {
        switch (endReason) {
            case EndReason.Flock:
                return winnerIsMe
                    ? 'All your birds form one flock'
                    : 'All their birds form one flock'
            case EndReason.OpponentFlock:
                return winnerIsMe
                    ? 'Clearing regions left you one flock'
                    : 'Clearing regions left them one flock'
            case EndReason.Passes:
                return 'Both players passed'
        }
    }

    const reason = $derived.by(() => {
        if (session.gameCall) return undefined
        const endReason = session.gameState.endReason
        if (endReason === undefined) throw Error('A finished game records why it ended')
        return reasonFor(endReason, winners[0] !== undefined && winners[0] === session.myPlayer?.id)
    })

    const headline = $derived.by(() => {
        if (session.gameState.endReason === EndReason.Passes) return 'A draw'
        const [winner] = winners
        if (winner === undefined) throw Error('A won game has its winner')
        return winner === session.myPlayer?.id ? 'You win' : `${nameOf(winner)} wins`
    })
</script>

<div class="ending">
    {#if reason}
        <span class="winner">{headline}</span>
        <span class="reason" title={reason}>{reason}</span>
    {:else}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {/if}
</div>

<style>
    /* Within the height the action panel holds: the winner over the reason, the reason trimmed
       rather than wrapped. */
    .ending {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 0;
        max-width: 100%;
        line-height: 1.2;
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

    .reason {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 15px;
        color: var(--volo-ink-quiet);
    }

    @media (max-width: 639px) {
        .reason {
            font-size: 13px;
        }
    }
</style>
