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
            {#if gameSession.pickingDecision}
                <span class="cue">Pick an Action</span>
            {/if}
        {:else if label.kind === 'seat'}
            <SeatName playerId={label.playerId} possessive /> turn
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
        height: 40px;
        padding: 0 18px;
        color: var(--wc-on-table);
        font-size: 17px;
        font-weight: 650;
    }

    .turn {
        display: inline-flex;
        gap: 0.3em;
        align-items: baseline;
    }

    /* A plain outlined button on the table. */
    /* The call to pick a Decision on the Actions below. */
    .cue {
        margin-left: 10px;
        padding: 2px 10px;
        border-radius: 999px;
        background: var(--wc-gold);
        color: var(--wc-ink);
        font-size: 14px;
        font-weight: 650;
    }

    .undo {
        min-height: 32px;
        padding: 0 14px;
        border: 1px solid var(--wc-table-line-strong);
        border-radius: var(--wc-radius);
        color: var(--wc-on-table);
        font-size: 15px;
        font-weight: 600;
    }

    .undo:hover:enabled {
        border-color: var(--wc-on-table);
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
            min-height: 34px;
            padding: 0 12px;
            font-size: 13px;
        }

        .cue {
            margin-left: 6px;
            padding: 1px 8px;
            font-size: 12.5px;
        }
    }
</style>
