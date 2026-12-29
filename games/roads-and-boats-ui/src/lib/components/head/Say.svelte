<script lang="ts">
    import { isPlayerCall } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { joined } from '$lib/words/goodWords.js'
    import { promptFor, waitingWords } from '$lib/words/prompts.js'
    import HistoryNote from '../history/HistoryNote.svelte'

    const session = getGameSession()

    const winners = $derived.by(() => {
        const { gameCall, gameState } = session
        if (!gameCall) return gameState.winningPlayerIds
        const winnerId = isPlayerCall(gameCall) ? gameCall.declaredWinnerId : undefined
        return winnerId === undefined ? [] : [winnerId]
    })
    const words = $derived.by(() => {
        if (session.over) {
            if (session.gameState.solo) {
                return session.gameCall ? 'The game was ended.' : 'Your twenty turns are over.'
            }
            const names = winners.map((playerId) => session.getPlayerName(playerId))
            return `${names.length > 0 ? joined(names) : 'Nobody'} won the game.`
        }
        if (session.wonder.isPutOff)
            return 'You decide on bricks when your turn comes. You can still change it with Undo.'
        if (session.acting) return promptFor(session)
        if (session.planning.isDone)
            return 'The rest plays by itself. You can still change it with Undo.'
        return waitingWords(session).join(' ') || 'Waiting for the others.'
    })
</script>

{#if session.isViewingHistory}<HistoryNote />{:else}
    <p class:long={words.length > 74} role="status" aria-live="polite">{words}</p>
{/if}

<style>
    p {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: 16.5px;
        font-weight: 700;
        line-height: 18px;
        text-wrap: balance;
    }

    .long {
        font-size: 15px;
        line-height: 16px;
    }

    @container game (width >= 780px) {
        p,
        .long {
            font-size: 20px;
            line-height: 23px;
        }

        .long {
            font-size: 17.5px;
            line-height: 20px;
        }
    }
</style>
