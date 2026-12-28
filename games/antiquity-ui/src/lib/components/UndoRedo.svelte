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
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionWords } from '$lib/words/actionWords.js'
    import EntryLine from './EntryLine.svelte'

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
            >{#each historyEntries([action]) as entry (entry.id)}<EntryLine {entry} />{/each}</span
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
        padding: 5px 12px 6px;
        border: 1.5px solid var(--aq-ink);
        border-radius: 3px;
        font-size: 16px;
        font-weight: 700;
        line-height: 1.25;
        white-space: nowrap;
        color: var(--aq-ink);
        background: var(--aq-paper-bright);
        -webkit-touch-callout: none;
        user-select: none;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    button:disabled {
        opacity: 0.4;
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
            background: var(--aq-paper-hover);
        }
    }

    @container game (width < 780px) {
        button {
            padding: 6px 10px;
            font-size: 15px;
        }

        .restart {
            padding-inline: 8px;
        }

        .label {
            display: none;
        }
    }

    @container game (width < 400px) {
        .controls {
            gap: 5px;
        }

        button {
            padding-inline: 8px;
        }

        .restart {
            padding-inline: 6px;
        }
    }
</style>
