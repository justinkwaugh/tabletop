<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { gameEndView, winnerLine } from '$lib/utils/gameEnd.js'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    const view = $derived(gameEndView(gameSession.gameState, gameSession.actions))
    const heading = $derived(
        winnerLine(view.winnerIds.map((playerId) => gameSession.getPlayerName(playerId)))
    )
</script>

<div class="end">
    {#if gameSession.gameCall}
        <CalledGameEnding />
    {:else}
        <h2>{heading}</h2>
        {#if view.endLabels.length > 0}
            <p class="reason">{view.endLabels.join(' · ')}</p>
        {/if}
        <ol class="ranking" aria-label="Final cash">
            {#each view.ranking as row (row.playerId)}
                <li>
                    <span class="place">{row.place}</span>
                    <SeatName playerId={row.playerId} />
                    <span class="leader"></span>
                    <b>${row.cash}</b>
                    <small>+${row.lastDividends} last dividends</small>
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
        padding: 12px 14px;
    }

    h2 {
        margin: 0;
        font-size: 22px;
        font-weight: 800;
    }

    .reason {
        margin: -2px 0 0;
        color: var(--wc-ink-soft);
        font-size: 14px;
        font-weight: 600;
    }

    .ranking {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-width: 560px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 16px;
    }

    .ranking li {
        display: flex;
        align-items: baseline;
        gap: 8px;
    }

    .place {
        width: 1em;
        color: var(--wc-ink-soft);
        font-weight: 700;
    }

    .leader {
        flex: 1;
        border-bottom: 1px dotted var(--wc-line);
    }

    b {
        font-variant-numeric: tabular-nums;
    }

    small {
        min-width: 9.5em;
        color: var(--wc-muted);
        font-size: 12.5px;
    }

    @media (max-width: 639px) {
        h2 {
            font-size: 19px;
        }

        .ranking li {
            flex-wrap: wrap;
        }

        small {
            min-width: 0;
            width: 100%;
            padding-left: calc(1em + 8px);
        }
    }
</style>
