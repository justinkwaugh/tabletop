<script lang="ts">
    import { assertExists, GameResult } from '@tabletop/common'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { signed } from '$lib/model/signed.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const nameOf = (playerId: string) =>
        playerId === session.myPlayer?.id ? 'You' : session.getPlayerName(playerId)

    const ending = $derived.by(() => {
        if (session.gameCall) return undefined
        const state = session.gameState
        const [first, second] = state.players.map((player) => player.playerId)
        const totals = `${signed(state.score(first).total)} to ${signed(state.score(second).total)}`
        if (state.result === GameResult.Draw) {
            return { headline: 'A draw', reason: `${totals}, and level on the best colour` }
        }
        const [winner] = state.winningPlayerIds
        assertExists(winner, 'A won game of Streetcar Suburb names its winner')
        const loser = state.opponentOf(winner)
        const name = nameOf(winner)
        return {
            headline: name === 'You' ? 'You win' : `${name} wins`,
            reason: state.decidedByTiebreak()
                ? `${totals}, on the best colour: ${state.score(winner).best} to ${state.score(loser).best}`
                : `${signed(state.score(winner).total)} to ${signed(state.score(loser).total)}`
        }
    })
</script>

<div class="ending">
    {#if session.gameCall || ending === undefined}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <span class="winner">{ending.headline}</span>
        <span class="reason">{ending.reason}</span>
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
        font-weight: 700;
        letter-spacing: 0.04em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
        color: var(--sc-ink);
    }

    .reason {
        font-size: 15px;
        color: var(--sc-ink-quiet);
        font-variant-numeric: tabular-nums;
    }
</style>
