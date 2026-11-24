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
        <button type="button" class="undo" onclick={() => gameSession.undo()}>Undo</button>
    {/if}
</div>

<style>
    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 44px;
        padding: 0 14px;
        color: var(--pr-ink);
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0.08em;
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
        border-radius: 8px;
        color: var(--pr-ink);
        font-weight: 700;
        letter-spacing: 0.08em;
        text-decoration: underline;
        text-underline-offset: 3px;
        text-transform: uppercase;
    }

    .undo:hover {
        background: var(--pr-pill);
    }

    @media (max-width: 639px) {
        .header {
            height: 32px;
            padding: 0 8px;
            font-size: 14px;
        }

        .undo {
            min-height: 30px;
            font-size: 13px;
        }
    }
</style>
