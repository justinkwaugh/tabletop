<script lang="ts">
    import { assertExists, Color } from '@tabletop/common'
    import { EndedBy } from '@tabletop/tak'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    function nameOf(playerId: string): string {
        return playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)
    }

    // A road, or the flat count once the board filled or a player ran out of pieces; with the
    // rulebook's multi-game score, the board's area and the winner's unplayed pieces.
    const outcome = $derived.by(() => {
        if (session.gameCall) return undefined
        const state = session.gameState
        const winners = state.winningPlayerIds
        const [winner] = winners
        assertExists(winner, 'A finished game has a winner')
        assertExists(state.endedBy, 'A finished game records how it ended')
        const isDraw = winners.length > 1
        const area = state.board.size * state.board.size
        const score = isDraw
            ? ''
            : ` · ${area} + ${state.board.reserveCount(state.colorOf(winner))} = ${state.takScore(winner)}`
        if (state.endedBy === EndedBy.Road) {
            return { winner, isDraw, reason: `Road${score}` }
        }
        const white = state.board.flatCount(Color.White)
        const black = state.board.flatCount(Color.Black)
        const komi = session.komi > 0 ? ` + ${session.komi} komi` : ''
        const why = state.board.isFull() ? 'Board full' : 'Out of pieces'
        return { winner, isDraw, reason: `${why} · flats ${white} to ${black}${komi}${score}` }
    })
</script>

<div class="ending">
    {#if outcome}
        <span class="winner">
            {#if outcome.isDraw}
                A draw
            {:else}
                {outcome.winner === session.myPlayer?.id
                    ? 'You win'
                    : `${nameOf(outcome.winner)} wins`}
            {/if}
        </span>
        <span class="reason" title={outcome.reason}>{outcome.reason}</span>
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
        color: var(--tak-ink-quiet);
    }

    @media (max-width: 639px) {
        .reason {
            font-size: 13px;
        }
    }
</style>
