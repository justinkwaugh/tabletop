<script lang="ts">
    import { assertExists, GameResult } from '@tabletop/common'
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    // Most points wins, then most islands, then most bridges.
    const ending = $derived.by(() => {
        const state = session.gameState
        const [a, b] = state.players.map((player) => ({
            playerId: player.playerId,
            ...state.standing(player.playerId)
        }))
        assertExists(b, 'Ponte del Diavolo has two players')
        if (state.result === GameResult.Draw) {
            return { text: `Draw, ${a.points}–${b.points}`, winner: undefined }
        }
        const [winnerId] = state.winningPlayerIds
        assertExists(winnerId, 'A won game names its winner')
        const [winner, loser] = winnerId === a.playerId ? [a, b] : [b, a]
        const decider =
            winner.points !== loser.points
                ? `${winner.points}–${loser.points}`
                : winner.islands !== loser.islands
                  ? `on islands, ${winner.islands}–${loser.islands}`
                  : `on bridges, ${winner.bridges}–${loser.bridges}`
        const name =
            winnerId === session.myPlayer?.id
                ? 'You win'
                : `${session.getPlayerName(winnerId)} wins`
        return { text: `${name} ${decider}`, winner: winnerId }
    })
</script>

<div class="ending">
    {#if session.gameCall}
        <CalledGameEnding class="text-[18px] tracking-[0.02em]" />
    {:else}
        <span class="winner">{ending.text}</span>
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
        letter-spacing: 0.04em;
        white-space: nowrap;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--ponte-ink);
    }
</style>
