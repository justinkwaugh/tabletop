<script lang="ts">
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte'

    const session = getGameSession()

    const activePlayerId = $derived(session.gameState.activePlayerIds[0])
    const canUndo = $derived(
        !session.isViewingHistory && (session.hasLocalSelection || !!session.undoableAction)
    )
</script>

<div class="turn">
    <div class="who">
        {#if session.isViewingHistory}
            History
        {:else if session.gameState.result}
            End of game
        {:else if session.isMyTurn}
            Your turn
        {:else}
            <PlayerName playerId={activePlayerId} possessive={true} /> turn
        {/if}
    </div>
    {#if canUndo}
        <button type="button" class="undo" onclick={() => session.undo()}>Undo</button>
    {/if}
</div>

<style>
    .turn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 46px;
        margin: 0 16px;
        border-bottom: 1.5px solid #1b1712;
        font:
            27px/1 'Bridges Display',
            Georgia,
            serif;
    }

    .undo {
        padding: 5px 14px 6px;
        border: 2px solid #1b1712;
        border-radius: 6px;
        font:
            19px/1 'Bridges Display',
            Georgia,
            serif;
        cursor: pointer;
    }

    .undo:hover {
        background: #1b1712;
        color: #fde3b4;
    }

    @media (max-width: 639px) {
        .turn {
            height: 36px;
            margin: 0 10px;
            font-size: 21px;
        }

        .undo {
            padding: 3px 10px 4px;
            font-size: 16px;
        }
    }
</style>
