<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { turnLabel } from '$lib/utils/turnLabel.js'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    // Bids hand the table to other players within one player's turn.
    const label = $derived(
        turnLabel({
            viewingHistory: gameSession.isViewingHistory,
            ended: gameSession.gameState.result !== undefined,
            myTurn: gameSession.isMyTurn,
            actingPlayerId:
                gameSession.gameState.activePlayerIds[0] ??
                gameSession.gameState.turnManager.currentTurn()?.playerId
        })
    )
</script>

<div class="header">
    <div class="turn">
        {#if label.kind === 'history'}
            History
        {:else if label.kind === 'end'}
            End of game
        {:else if label.kind === 'yours'}
            Your turn
        {:else if label.kind === 'seat'}
            <SeatName playerId={label.playerId} possessive /> turn
        {/if}
    </div>
    {#if gameSession.hasLocalSelection || gameSession.undoableAction}
        <button
            type="button"
            class="undo"
            disabled={gameSession.busy}
            onclick={() => gameSession.undo()}>Undo</button
        >
    {/if}
</div>

<style>
    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 40px;
        padding: 0 18px;
        color: var(--wc-on-table);
        font-family: var(--wc-font-display);
        font-size: 17px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    .turn {
        display: inline-flex;
        gap: 0.3em;
        align-items: baseline;
    }

    .undo {
        min-height: 34px;
        padding: 0 8px;
        border-radius: 2px;
        color: var(--wc-on-table);
        font-weight: 700;
        letter-spacing: 0.12em;
        text-decoration: underline;
        text-underline-offset: 3px;
        text-transform: uppercase;
    }

    .undo:hover:enabled {
        text-decoration-color: var(--wc-gold);
    }

    /* While a save is in flight. */
    .undo:disabled {
        color: var(--wc-disabled);
        cursor: default;
    }

    @media (max-width: 639px) {
        .header {
            height: 36px;
            padding: 0 8px;
            font-size: 14px;
        }

        .undo {
            font-size: 13px;
        }
    }
</style>
