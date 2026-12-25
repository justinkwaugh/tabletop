<script lang="ts">
    import { fade } from 'svelte/transition'
    import { RestartTurnConfirm } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Whose turn it is, or that the table shows the history or a finished game. Beside your own,
    // once it has run to several moves, the way back to its start.
    const session = getGameSession()

    const turnPlayerId = $derived(session.gameState.turnManager.currentTurn()?.playerId)
    const IN = { duration: 200 }
    const OUT = { duration: 120 }

    const restart = $derived(session.turnRestart)
    const restartId = $props.id()
    let restartButton: HTMLButtonElement | undefined = $state()
</script>

<div class="title">
    {#if session.isViewingHistory}
        <div in:fade={IN} out:fade={OUT}>History</div>
    {:else if session.gameState.result}
        <div in:fade={IN} out:fade={OUT}>End of game</div>
    {:else if session.isMyTurn}
        <div in:fade={IN} out:fade={OUT}>
            Your turn{#if restart}<button
                    bind:this={restartButton}
                    type="button"
                    class="restart"
                    popovertarget={restartId}
                    aria-label="Restart turn"
                    title="Restart turn"
                    disabled={session.busy}
                    ><svg viewBox="0 0 24 24" aria-hidden="true"
                        ><path d="M5.2 12.4a7 7 0 1 0 2.2-5.5M4.4 3.6v4.6H9"></path></svg
                    ></button
                >{/if}
        </div>
    {:else}
        <div in:fade={IN} out:fade={OUT}>
            {#if turnPlayerId}<span class="name">{session.getPlayerName(turnPlayerId)}</span><span
                    >’s&nbsp;turn</span
                >{/if}
        </div>
    {/if}
</div>
{#if restart}
    <RestartTurnConfirm
        id={restartId}
        anchor={restartButton}
        question="Restart your turn?"
        detail="It takes back your last {restart.undoneCount} moves. Redo brings them back."
        disabled={session.busy}
        onconfirm={() => session.restartTurn()}
    />
{/if}

<style>
    .title {
        display: grid;
        min-width: 0;
        font-family: var(--mx-display);
        font-size: var(--title-size, 21px);
        line-height: 1.15;
        white-space: nowrap;
    }

    .title > * {
        display: flex;
        grid-area: 1 / 1;
        min-width: 0;
    }

    /* Reaches past its line for a thumb, without making the line taller. */
    .restart {
        margin-block: -7px;
        padding: 7px 10px;
        border-radius: 5px;
    }

    .restart svg {
        width: 0.86em;
        height: 0.86em;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    /* As Redo is, dimmed only once it has been off a while. */
    .restart:disabled {
        opacity: 0.4;
        transition: opacity 0.12s 0.25s;
    }

    @media (hover: hover) {
        .restart:not(:disabled):hover {
            background: var(--mx-panel-hover);
        }
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
    }
</style>
