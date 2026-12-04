<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { playerLabel, winVerb } from '$lib/utils/describeAction.js'
    import { gameEndView } from '$lib/utils/gameEnd.js'

    const gameSession = getGameSession()

    const view = $derived(gameEndView(gameSession.gameState, gameSession.actions))
    const reader = $derived({
        viewerId: gameSession.myPlayerId,
        nameOf: (playerId: string) => gameSession.getPlayerName(playerId)
    })
</script>

<div class="end">
    {#if gameSession.gameCall}
        <CalledGameEnding />
    {:else}
        <h2>
            {#each view.winnerIds as winnerId, index (winnerId)}
                {#if index > 0}<span>{' and '}</span>{/if}<span
                    class="seat"
                    style:--seat={gameSession.colors.getPlayerUiColor(winnerId)}
                    >{playerLabel(winnerId, index, reader)}</span
                >
            {/each}
            {winVerb(view.winnerIds, gameSession.myPlayerId)}
        </h2>
        {#if view.endLabel}<p class="reason">{view.endLabel}</p>{/if}
        <ol class="ranking" aria-label="Final cash">
            {#each view.ranking as row (row.playerId)}
                <li>
                    <span class="place">{row.place}.</span>
                    <span
                        class="seat"
                        style:--seat={gameSession.colors.getPlayerUiColor(row.playerId)}
                        >{gameSession.getPlayerName(row.playerId)}</span
                    >
                    <b>${row.cash}</b>
                </li>
            {/each}
        </ol>
    {/if}
</div>

<style>
    .end {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-right: 160px;
    }

    h2 {
        margin: 0;
        font-size: 22px;
        font-weight: 800;
    }

    .reason {
        margin: -4px 0 0;
        color: var(--pr-ink-soft);
        font-size: 14px;
        font-weight: 600;
    }

    .ranking {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 18px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 16px;
    }

    .ranking li {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
    }

    .place {
        color: var(--pr-ink-soft);
        font-weight: 700;
    }

    .seat {
        border-bottom: 3px solid var(--seat);
        font-weight: 700;
    }

    @media (max-width: 639px) {
        .end {
            padding-right: 0;
        }

        h2 {
            font-size: 19px;
        }
    }
</style>
