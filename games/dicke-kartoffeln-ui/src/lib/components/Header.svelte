<script lang="ts">
    import { onDestroy } from 'svelte'
    import { fade } from 'svelte/transition'
    import {
        PlayerName,
        ReplayList,
        createReplayListTrigger,
        type ReplayListWording,
        type ReplayStep
    } from '@tabletop/frontend-components'
    import { isSubmitPlan } from '@tabletop/dicke-kartoffeln'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describePlan } from '$lib/utils/describe.js'
    import { roundLabel } from '$lib/utils/rounds.js'

    const UndonePlans: ReplayListWording = {
        redo: { heading: 'Redo undone plans', dismiss: 'Skip this plan' },
        replay: { heading: 'Replay undone plans', dismiss: 'Remove from the list' }
    }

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

    // Farmers sharing one screen have not seen what the others sealed.
    const sealedFromHolder = (step: ReplayStep) =>
        gameSession.game.hotseat && step.action.playerId !== gameSession.myPlayerId
    function planText(step: ReplayStep): string {
        const text = !isSubmitPlan(step.action)
            ? step.action.type
            : sealedFromHolder(step)
              ? 'sealed plan'
              : describePlan(step.action.plan)
        return text.charAt(0).toUpperCase() + text.slice(1)
    }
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
                    wording={UndonePlans}
                    onclose={() => (gameSession.replayListShown = false)}
                >
                    {#snippet step(step, named)}
                        {#if named && step.action.playerId}
                            <span class="farmer"><PlayerName playerId={step.action.playerId} /></span>
                        {/if}
                        {planText(step)}
                    {/snippet}
                </ReplayList>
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

        --header-popover-border: 2px solid #6e3b1c;
        --header-popover-radius: 10px;
        --header-popover-surface: #fff6dc;
        --header-popover-text: #3d2410;
        --header-popover-size: 15px;
        --header-popover-dim: rgba(61, 36, 16, 0.6);
        --header-popover-accent: #6e3b1c;
        --header-popover-rule: rgba(110, 59, 28, 0.35);
        --header-popover-hover: rgba(110, 59, 28, 0.12);
        --header-popover-heading-size: 13px;
        --header-popover-heading-weight: 400;
        --header-popover-heading-spacing: 0.06em;
        --header-popover-heading-transform: uppercase;
        --header-popover-button-text: #6e3b1c;
        --header-popover-button-size: 13px;
        --header-popover-button-weight: 400;
        --header-popover-button-spacing: 0.06em;
        --header-popover-button-transform: uppercase;
    }

    .farmer {
        display: block;
        font-size: 12px;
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
