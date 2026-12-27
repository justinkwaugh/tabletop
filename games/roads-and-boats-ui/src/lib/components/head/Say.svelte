<script lang="ts">
    import { isPlayerCall } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { joined } from '$lib/words/goodWords.js'
    import { promptFor, waitingFor } from '$lib/words/prompts.js'
    import HistoryNote from '../history/HistoryNote.svelte'

    const session = getGameSession()

    const others = $derived(
        waitingFor(session).map(({ playerIds, words }) => {
            const names = playerIds.map((playerId) => session.getPlayerName(playerId))
            return `${joined(names)} ${words}.`
        })
    )
    const winners = $derived.by(() => {
        const { gameCall, gameState } = session
        if (!gameCall) return gameState.winningPlayerIds
        const winnerId = isPlayerCall(gameCall) ? gameCall.declaredWinnerId : undefined
        return winnerId === undefined ? [] : [winnerId]
    })
    const words = $derived.by(() => {
        if (session.acting) return promptFor(session)
        if (session.over) {
            if (session.gameState.solo) return 'Your twenty turns are over.'
            const names = winners.map((playerId) => session.getPlayerName(playerId))
            return `${names.length > 0 ? joined(names) : 'Nobody'} won the game.`
        }
        return others.join(' ') || 'Waiting for the others.'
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
