<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    // Bids and delegated builds hand the table to other players within one player's turn.
    const currentTurnPlayerId = $derived(
        gameSession.gameState.activePlayerIds[0] ??
            gameSession.gameState.turnManager.currentTurn()?.playerId
    )
</script>

<div class="header">
    <div class="turn">
        {#if gameSession.isViewingHistory}
            History
        {:else if gameSession.gameState.result}
            End of game
        {:else if !gameSession.isMyTurn && currentTurnPlayerId}
            <SeatName playerId={currentTurnPlayerId} possessive /> turn
        {:else}
            Your turn
        {/if}
    </div>
    {#if gameSession.hasLocalSelection || gameSession.undoableAction}
        <button
            type="button"
            class="undo"
            disabled={gameSession.busy && !gameSession.hasLocalSelection}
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
        padding: 0 10px;
        color: var(--pr-table-ink);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 21px;
        font-weight: 700;
    }

    .turn {
        display: inline-flex;
        gap: 0.3em;
        align-items: baseline;
    }

    .undo {
        min-height: 34px;
        padding: 0 8px;
        border-radius: 8px;
        color: var(--pr-table-ink);
        font-size: 19px;
        font-weight: 700;
        text-decoration: underline;
        text-underline-offset: 4px;
    }

    .undo:hover:enabled {
        background: var(--pr-frame);
    }

    /* While a save is in flight. */
    .undo:disabled {
        color: var(--pr-table-ink-off);
        cursor: default;
    }

    @media (max-width: 639px) {
        .header {
            height: 36px;
            padding: 0 8px;
            font-size: 18px;
        }

        .undo {
            font-size: 17px;
        }
    }
</style>
