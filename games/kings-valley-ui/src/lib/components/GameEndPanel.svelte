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

    // The reason stands as a line of its own under the winner, so it opens with a capital. The
    // valley names the side whose king came to rest there, as the trays name the sides; a trapped
    // king is the loser's, named as the player.
    const REASONS: Record<EndReason, (names: { winnerSide: string; loser: string }) => string> = {
        [EndReason.Valley]: ({ winnerSide }) => `The ${winnerSide} rests in the valley`,
        [EndReason.Trapped]: ({ loser }) => `${loser} king is trapped`
    }

    const reason = $derived.by(() => {
        if (session.gameCall) return undefined
        const loser = session.gameState.opponentOf(winner)
        const name = loser === session.myPlayer?.id ? 'Your' : `${session.getPlayerName(loser)}'s`
        return REASONS[session.gameState.endReason()]({
            winnerSide: session.sideName(session.sideOf(winner)),
            loser: name
        })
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
    /* On a narrow card the reason drops under the winner, so that the winner's name is never what
       gives way. */
    .ending {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: center;
        column-gap: 10px;
        row-gap: 2px;
        text-align: center;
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
        max-width: 100%;
        color: var(--kv-ink);
    }

    .reason {
        font-size: 15px;
        color: var(--kv-ink-quiet);
    }
</style>
