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
    import EntrySlip from '$lib/history/EntrySlip.svelte'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import { counted } from '$lib/words/counted.js'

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

{#snippet told(action: GameAction, _named: boolean)}
    {@const words = actionWords(action)}
    {#if words}
        {words}
    {:else}
        <span class="told"
            >{#each historyEntries([action]) as entry (entry.id)}<EntrySlip {entry} />{/each}</span
        >
    {/if}
{/snippet}

{#if usable}
    <div class="controls">
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                class="restart"
                popovertarget={restartId}
                aria-label="Restart turn"
                title="Restart turn"
                disabled={session.busy}
                ><svg viewBox="0 0 24 24" aria-hidden="true"
                    ><path d="M5.2 12.4a7 7 0 1 0 2.2-5.5M4.4 3.6v4.6H9"></path></svg
                ><span class="label">Restart turn</span></button
            >
            <RestartTurnConfirm
                id={restartId}
                anchor={restartButton}
                question="Restart your turn?"
                detail="This undoes your last {counted(
                    restart.undoneCount,
                    'action'
                )}. You can still redo {restart.undoneCount === 1 ? 'it' : 'them'}."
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
            disabled={!canUndo || session.isViewingHistory}>Undo</button
        >
        {#if undoList.shown}
            <UndoList
                targets={session.undoableTargets}
                id={undoListId}
                anchor={undoButton}
                width={330}
                step={told}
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
                : !listed}>{replayPlan === undefined ? 'Redo' : 'Replay'}</button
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
                    {@render told(replayStep.describedAction, named)}
                {/snippet}
            </ReplayList>
        {/if}
    </div>
{/if}

<style>
    .controls {
        display: flex;
        flex: none;
        gap: 6px;
    }

    button {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 34px;
        padding: 3px 12px 5px;
        border: 2px solid var(--hc-belt-line);
        border-radius: 5px;
        font-size: 17px;
        line-height: 1.2;
        white-space: nowrap;
        color: var(--hc-on-belt);
        -webkit-touch-callout: none;
        user-select: none;
    }

    button:not(:disabled) {
        border-color: var(--hc-on-belt);
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    button:disabled {
        opacity: 0.5;
        transition: opacity 0.12s 0.25s;
    }

    svg {
        width: 17px;
        height: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .told {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: var(--hc-belt-hover);
        }
    }

    @container game (width < 1290px) {
        .restart {
            padding-inline: 8px;
        }

        .label {
            display: none;
        }
    }

    @container game (width < 780px) {
        .controls {
            gap: 5px;
        }

        button {
            min-height: 32px;
            padding-inline: 8px;
            font-size: 15.5px;
        }

        .restart {
            padding-inline: 6px;
        }
    }
</style>
