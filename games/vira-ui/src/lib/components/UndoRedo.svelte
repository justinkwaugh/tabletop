<script lang="ts">
    import { onDestroy } from 'svelte'
    import type { GameAction } from '@tabletop/common'
    import {
        createReplayListTrigger,
        createUndoListTrigger,
        ReplayList,
        RestartTurnConfirm,
        UndoList
    } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionLines } from '$lib/utils/actionDescription.js'
    import ActionText from './ActionText.svelte'

    // Restart turn, Undo and Redo, at the right of the header. Holding Undo or Redo lists the steps
    // it may go through at once; Redo reads Replay, and opens its list, once the player has moved
    // on another way (docs/user-interactions.md).
    const gameSession = getGameSession()

    const canUndo = $derived(gameSession.canUndo)
    const replayPlan = $derived(gameSession.replayPlan)
    const plan = $derived(replayPlan ?? gameSession.redoPlan)
    const shown = $derived(
        canUndo || gameSession.redoableAction !== undefined || replayPlan !== undefined
    )
    const blocked = $derived(gameSession.busy || gameSession.isViewingHistory)
    const listsSteps = $derived(!blocked && plan !== undefined && plan.runnableCount > 0)
    const restart = $derived(gameSession.turnRestart)
    const whose = $derived(
        restart?.target.playerId === undefined ||
            restart.target.playerId === gameSession.myPlayer?.id
            ? 'your'
            : `${gameSession.getPlayerName(restart.target.playerId)}’s`
    )

    const id = $props.id()
    const undoListId = `${id}-undo`
    const redoListId = `${id}-redo`
    const restartId = `${id}-restart`
    let undoButton: HTMLButtonElement | undefined = $state()
    let redoButton: HTMLButtonElement | undefined = $state()
    let restartButton: HTMLButtonElement | undefined = $state()

    const undoList = createUndoListTrigger(
        () => gameSession,
        () => blocked
    )
    const redoList = createReplayListTrigger(
        () => gameSession,
        () => blocked
    )
    onDestroy(() => {
        undoList.destroy()
        redoList.destroy()
    })

    // Each step in words, told after the actions before it: those played, then the plan's own.
    const lines = $derived(
        actionLines(
            [...gameSession.actions, ...(plan?.steps ?? []).map((step) => step.describedAction)],
            gameSession.names,
            gameSession.consultableActionIds
        )
    )
</script>

{#snippet told(action: GameAction)}
    {@const line = lines.get(action.id)}
    {#if line}<span><ActionText {line} /></span>{/if}
{/snippet}

{#if shown}
    {#if restart}
        <button
            bind:this={restartButton}
            type="button"
            class="reversal restart"
            popovertarget={restartId}
            aria-label="Restart turn"
            title="Restart turn"
            disabled={gameSession.busy}
            ><svg viewBox="0 0 24 24" aria-hidden="true"
                ><path d="M5.2 12.4a7 7 0 1 0 2.2-5.5M4.4 3.6v4.6H9"></path></svg
            ><span class="label">Restart turn</span></button
        >
        <div class="popover">
            <RestartTurnConfirm
                id={restartId}
                anchor={restartButton}
                question="Restart {whose} turn?"
                detail="It takes back {whose} last {restart.undoneCount} actions. Redo brings them back."
                disabled={gameSession.busy}
                onconfirm={() => gameSession.restartTurn()}
            />
        </div>
    {/if}
    <button
        bind:this={undoButton}
        type="button"
        class="reversal undo"
        aria-haspopup={undoList.offered ? 'dialog' : undefined}
        aria-expanded={undoList.offered ? undoList.shown : undefined}
        aria-controls={undoList.shown ? undoListId : undefined}
        {...undoList.handlers}
        disabled={!canUndo || (gameSession.busy && !gameSession.hasLocalSelection)}>Undo</button
    >
    {#if undoList.shown}
        <div class="popover">
            <UndoList
                targets={gameSession.undoableTargets}
                id={undoListId}
                anchor={undoButton}
                step={told}
                onclose={() => undoList.close()}
            />
        </div>
    {/if}
    <button
        bind:this={redoButton}
        type="button"
        class="reversal redo"
        aria-haspopup={listsSteps ? 'dialog' : undefined}
        aria-expanded={listsSteps ? gameSession.replayListShown : undefined}
        aria-controls={gameSession.replayListShown ? redoListId : undefined}
        {...redoList.handlers}
        disabled={replayPlan === undefined
            ? blocked || gameSession.redoableAction === undefined
            : !listsSteps}>{replayPlan === undefined ? 'Redo' : 'Replay'}</button
    >
    {#if plan !== undefined && gameSession.replayListShown}
        <div class="popover">
            <ReplayList
                {plan}
                list={replayPlan === undefined ? 'redo' : 'replay'}
                id={redoListId}
                anchor={redoButton}
                onclose={() => (gameSession.replayListShown = false)}
            >
                {#snippet step(replayStep)}
                    {@render told(replayStep.describedAction)}
                {/snippet}
            </ReplayList>
        </div>
    {/if}
{/if}

<style>
    /* The lists and the question sit in the top layer; here only for their type, lighter than the
       header's. */
    .popover {
        display: contents;
        font-weight: 400;
    }

    .reversal {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
        padding: 4px 14px;
        border: 1px solid #e8c35a;
        border-radius: 999px;
        color: #e8c35a;
        white-space: nowrap;
        /* Held to open its list, so a hold selects nothing. */
        -webkit-touch-callout: none;
        user-select: none;
    }

    .reversal:hover:enabled {
        background: rgb(232 195 90 / 0.15);
    }

    /* Dimmed only once it has been off for longer than an undo takes, so it does not blink between
       presses. */
    .reversal:disabled {
        opacity: 0.4;
        transition: opacity 0.12s 0.25s;
    }

    svg {
        display: none;
        width: 15px;
        height: 15px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    /* Restart turn is its arrow alone unless the header has room to spare. */
    @container header (width < 1100px) {
        .restart {
            height: 34px;
            padding-inline: 8px;
        }

        svg {
            display: block;
        }

        .label {
            display: none;
        }
    }

    @container header (width < 440px) {
        .reversal {
            height: 26px;
            padding: 2px 10px;
            font-size: 0.8rem;
        }

        .restart {
            padding-inline: 7px;
        }
    }
</style>
