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
    import DeedLine from '../history/DeedLine.svelte'
    import Icon from '../ui/Icon.svelte'

    const session = getGameSession()

    const canUndo = $derived(session.hasLocalSelection || session.undoableAction !== undefined)
    const replayPlan = $derived(session.replayPlan)
    const usable = $derived(
        canUndo || session.redoableAction !== undefined || replayPlan !== undefined
    )
    const plan = $derived(replayPlan ?? session.redoPlan)
    const blocked = $derived(session.busy || session.isViewingHistory)
    const listed = $derived(!blocked && plan !== undefined && plan.runnableCount > 0)
    const restart = $derived(session.turnRestart)

    const id = $props.id()
    const undoListId = `${id}-undo`
    const redoListId = `${id}-redo`
    const restartId = `${id}-restart`
    let undoButton: HTMLButtonElement | undefined = $state()
    let redoButton: HTMLButtonElement | undefined = $state()
    let restartButton: HTMLButtonElement | undefined = $state()
    const undoList = createUndoListTrigger(
        () => session,
        () => blocked
    )
    const redoList = createReplayListTrigger(
        () => session,
        () => blocked
    )
    onDestroy(() => {
        undoList.destroy()
        redoList.destroy()
    })
</script>

{#snippet undone(action: GameAction, named: boolean)}
    <DeedLine {action} {named} planned={session.isPlanned(action)} />
{/snippet}

{#if usable}
    <div class="controls">
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                popovertarget={restartId}
                aria-label="Restart turn"
                title="Restart turn"
                disabled={session.busy}><Icon name="restart" /></button
            >
            <RestartTurnConfirm
                id={restartId}
                anchor={restartButton}
                question="Restart your turn?"
                detail="It takes back your last {restart.undoneCount} actions. Redo brings them back."
                disabled={session.busy}
                onconfirm={() => session.restartTurn()}
            />
        {/if}
        <button
            bind:this={undoButton}
            type="button"
            aria-haspopup={undoList.offered ? 'dialog' : undefined}
            aria-expanded={undoList.offered ? undoList.shown : undefined}
            aria-controls={undoList.shown ? undoListId : undefined}
            {...undoList.handlers}
            disabled={!canUndo || blocked}
            aria-label="Undo"
            title="Undo"><Icon name="undo" /></button
        >
        {#if undoList.shown}
            <UndoList
                targets={session.undoableTargets}
                id={undoListId}
                anchor={undoButton}
                width={330}
                step={undone}
                onclose={() => undoList.close()}
            />
        {/if}
        <button
            bind:this={redoButton}
            type="button"
            aria-haspopup={listed ? 'dialog' : undefined}
            aria-expanded={listed ? session.replayListShown : undefined}
            aria-controls={session.replayListShown ? redoListId : undefined}
            {...redoList.handlers}
            disabled={replayPlan === undefined
                ? blocked || session.redoableAction === undefined
                : !listed}
            aria-label={replayPlan === undefined ? 'Redo' : 'Replay'}
            title={replayPlan === undefined ? 'Redo' : 'Replay'}><Icon name="redo" /></button
        >
        {#if plan !== undefined && session.replayListShown}
            <ReplayList
                {plan}
                list={replayPlan === undefined ? 'redo' : 'replay'}
                id={redoListId}
                anchor={redoButton}
                width={330}
                onclose={() => (session.replayListShown = false)}
            >
                {#snippet step(replayStep, named)}
                    <DeedLine action={replayStep.describedAction} {named} />
                {/snippet}
            </ReplayList>
        {/if}
    </div>
{/if}

<style>
    .controls {
        display: flex;
        flex: none;
        gap: 4px;
    }

    button {
        display: grid;
        place-items: center;
        width: 41px;
        height: 40px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        color: var(--rb-ink);
        background: var(--rb-paper);
        -webkit-touch-callout: none;
        touch-action: manipulation;
        user-select: none;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    button:disabled {
        border-color: var(--rb-off);
        color: var(--rb-off);
        background: transparent;
        transition:
            color 0.12s 0.25s,
            border-color 0.12s 0.25s,
            background-color 0.12s 0.25s;
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: 1px;
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: #fff;
        }
    }

    @container game (width >= 780px) {
        .controls {
            gap: 5px;
        }

        button {
            width: 46px;
            height: 44px;
        }
    }
</style>
