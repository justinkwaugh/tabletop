<script lang="ts">
    import { onDestroy } from 'svelte'
    import { fade } from 'svelte/transition'
    import { PlayerName, createReplayListTrigger } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { roundLabel } from '$lib/utils/rounds.js'
    import ReplayList from './ReplayList.svelte'

    const gameSession = getGameSession()

    const redoListId = $props.id()
    let redoButton: HTMLButtonElement | undefined = $state()

    const label = $derived(roundLabel(gameSession.gameState.machineState))
    const canUndo = $derived(gameSession.hasLocalSelection || !!gameSession.undoableAction)
    const replayPlan = $derived(gameSession.replayPlan)
    const listPlan = $derived(replayPlan ?? gameSession.redoPlan)
    const reversalBlocked = $derived(gameSession.busy || gameSession.isViewingHistory)
    const listsSteps = $derived(!reversalBlocked && !!listPlan && listPlan.runnableCount > 0)
    const redoTrigger = createReplayListTrigger(
        () => gameSession,
        () => reversalBlocked
    )
    onDestroy(() => redoTrigger.destroy())
    const waitingFor = $derived(
        gameSession.gameState.activePlayerIds.filter(
            (playerId) => playerId !== gameSession.myPlayerId
        )
    )
</script>

<div class="header">
    <div class="status">
        {#if gameSession.isViewingHistory}
            <div in:fade={{ duration: 200 }}>History</div>
        {:else if gameSession.gameState.result}
            <div in:fade={{ duration: 200 }}>End of game</div>
        {:else}
            <div in:fade={{ duration: 200 }}>
                <span class="year">Year {gameSession.year} of {gameSession.setup.years}</span>
                {#if label}<span class="round">· {label.number} {label.name}</span>{/if}
                <span class="who">
                    {#if gameSession.myPlanningTurn}
                        — Your turn
                    {:else if waitingFor.length > 0}
                        — waiting for
                        {#each waitingFor as playerId, index (playerId)}{index > 0
                                ? ', '
                                : ''}<PlayerName {playerId} />{/each}
                    {/if}
                </span>
            </div>
        {/if}
    </div>
    <div class="buttons">
        {#if canUndo || gameSession.redoableAction || replayPlan}
            <button
                type="button"
                class="reversal"
                disabled={!canUndo}
                onclick={() => gameSession.undo()}>Undo</button
            >
            <button
                bind:this={redoButton}
                type="button"
                class="reversal"
                aria-haspopup={listsSteps ? 'dialog' : undefined}
                aria-expanded={listsSteps ? gameSession.replayListShown : undefined}
                aria-controls={gameSession.replayListShown ? redoListId : undefined}
                {...redoTrigger.handlers}
                disabled={replayPlan
                    ? !listsSteps
                    : gameSession.busy || !gameSession.redoableAction}
                >{replayPlan ? 'Replay' : 'Redo'}</button
            >
            {#if listPlan && gameSession.replayListShown}
                <ReplayList
                    plan={listPlan}
                    list={replayPlan ? 'replay' : 'redo'}
                    id={redoListId}
                    anchor={redoButton}
                    onclose={() => (gameSession.replayListShown = false)}
                />
            {/if}
        {/if}
        <button
            type="button"
            class="aid"
            class:open={gameSession.playerAidOpen}
            aria-label="Player aid"
            aria-expanded={gameSession.playerAidOpen}
            onclick={() => gameSession.togglePlayerAid()}>?</button
        >
    </div>
</div>

<style>
    .header {
        display: flex;
        min-height: 42px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 12px;
        color: #3d2410;
        font-family: 'Kartoffeln Typewriter', 'Courier New', monospace;
        font-size: 20px;
    }

    .round {
        color: #6e3b1c;
    }

    .who {
        font-size: 17px;
    }

    .reversal {
        border: 2px solid #6e3b1c;
        border-radius: 999px;
        padding: 0 14px;
        color: #6e3b1c;
        font-size: 18px;
    }

    .reversal:disabled {
        opacity: 0.35;
    }

    .buttons {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .aid {
        width: 30px;
        height: 30px;
        border: 2px solid #6e3b1c;
        border-radius: 999px;
        color: #6e3b1c;
        font-size: 18px;
        line-height: 1;
    }

    .aid.open {
        background: #6e3b1c;
        color: #fff6dc;
    }

    .reversal:hover:enabled,
    .aid:not(.open):hover {
        background: rgba(110, 59, 28, 0.12);
    }

    @media (max-width: 639px) {
        .header {
            min-height: 30px;
            font-size: 14px;
        }

        .who {
            font-size: 13px;
        }

        .reversal {
            font-size: 14px;
            padding: 0 10px;
        }
    }
</style>
