<script lang="ts">
    import { fade } from 'svelte/transition'
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const gameSession = getGameSession()

    const currentTurnPlayerId = $derived(
        gameSession.gameState.activePlayerIds[0] ??
            gameSession.gameState.turnManager.currentTurn()?.playerId
    )

    const undo = $derived(gameSession.undoButton)
</script>

<div
    class="flex h-[44px] max-sm:h-[30px] items-center justify-between px-4 max-sm:px-1 text-[#232d36] tracking-[0.08em]"
>
    <div class="header-grid grid text-[18px] max-sm:text-[14px]">
        {#if gameSession.isViewingHistory}
            <div in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>HISTORY</div>
        {:else if gameSession.gameState.result}
            <div in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>END OF GAME</div>
        {:else if !gameSession.isMyTurn}
            <div
                in:fade={{ duration: 200 }}
                out:fade={{ duration: 120 }}
                class="inline-flex gap-x-1"
            >
                <PlayerName
                    playerId={currentTurnPlayerId}
                    capitalization="uppercase"
                    possessive={true}
                    additionalClasses="tracking-widest"
                />
                <span>TURN</span>
            </div>
        {:else}
            <div in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>YOUR TURN</div>
        {/if}
    </div>

    <!-- UNDO: live and underlined while a press would do something; otherwise greyed in place,
         not hidden, with what stops it in italics beside it (no reason while a press saves). -->
    <div class="undo text-[18px] max-sm:text-[14px]">
        {#if undo}
            <button
                type="button"
                onclick={() => gameSession.undo()}
                class="header-button"
                class:live={undo.live}
                disabled={!undo.live}>UNDO</button
            >{#if undo.block}<span class="why">· {undo.block}</span>{/if}
        {/if}
    </div>
</div>

<style>
    .header-grid > * {
        grid-area: 1 / 1;
    }

    .undo {
        display: flex;
        align-items: baseline;
        white-space: nowrap;
    }

    .header-button {
        border-radius: 0.5rem;
        padding: 0.25rem 0.5rem;
        color: #232d36;
        letter-spacing: 0.08em;
    }

    .header-button.live {
        text-decoration: underline;
        text-decoration-thickness: 1.5px;
        text-underline-offset: 4px;
    }

    @media (hover: hover) {
        .header-button:hover:not(:disabled) {
            background: rgba(35, 45, 54, 0.1);
        }
    }

    /* Greyed in place, no underline: while a press saves (the confirm says Saving…), or when Undo
       cannot reach the last move, with the reason beside it. */
    .header-button:disabled {
        color: #7f8f9b;
        cursor: default;
    }

    .why {
        margin-left: -2px;
        padding-right: 0.5rem;
        color: #46596b;
        font-size: 15px;
        font-style: italic;
        letter-spacing: 0.02em;
    }

    @media (max-width: 639px) {
        .header-button {
            padding: 0.125rem 0.375rem;
        }

        .header-button.live {
            text-underline-offset: 3px;
        }

        .why {
            margin-left: -2px;
            padding-right: 0.375rem;
            font-size: 12px;
        }
    }
</style>
