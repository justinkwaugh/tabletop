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
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    // Restart turn, Undo and Redo, which becomes Replay once another move has been made instead.
    // Holding Undo or Redo lists the moves it could take. Both keep their place while either can be
    // used, so a press too many never meets the other.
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
    const restartId = `${id}-restart`
    const undoListId = `${id}-undo`
    const redoListId = `${id}-redo`
    let restartButton: HTMLButtonElement | undefined = $state()
    let undoButton: HTMLButtonElement | undefined = $state()
    let redoButton: HTMLButtonElement | undefined = $state()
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

{#snippet arrow()}<svg viewBox="0 0 24 24" aria-hidden="true"
        ><path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"></path></svg
    >{/snippet}

{#snippet told(action: GameAction, named: boolean)}
    {#each historyEntries([action]) as entry (entry.id)}
        <HistoryEntryLine {entry} {named} />
    {/each}
{/snippet}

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
        ></button
    >
    <RestartTurnConfirm
        id={restartId}
        anchor={restartButton}
        question="Restart your turn?"
        detail="It takes back your last {restart.undoneCount} moves. Redo brings them back."
        disabled={session.busy}
        onconfirm={() => session.restartTurn()}
    />
{/if}
{#if usable}
    <button
        bind:this={undoButton}
        type="button"
        aria-haspopup={undoList.offered ? 'dialog' : undefined}
        aria-expanded={undoList.offered ? undoList.shown : undefined}
        aria-controls={undoList.shown ? undoListId : undefined}
        {...undoList.handlers}
        disabled={!canUndo}>{@render arrow()}<span>Undo</span></button
    >
    {#if undoList.shown}
        <UndoList
            targets={session.undoableTargets}
            id={undoListId}
            anchor={undoButton}
            width={320}
            step={told}
            onclose={() => undoList.close()}
        />
    {/if}
    <button
        bind:this={redoButton}
        type="button"
        class="redo"
        aria-haspopup={listed ? 'dialog' : undefined}
        aria-expanded={listed ? session.replayListShown : undefined}
        aria-controls={session.replayListShown ? redoListId : undefined}
        {...redoList.handlers}
        disabled={replayPlan === undefined
            ? blocked || session.redoableAction === undefined
            : !listed}
        >{@render arrow()}<span>{replayPlan === undefined ? 'Redo' : 'Replay'}</span></button
    >
    {#if plan !== undefined && session.replayListShown}
        <ReplayList
            {plan}
            list={replayPlan === undefined ? 'redo' : 'replay'}
            id={redoListId}
            anchor={redoButton}
            width={320}
            onclose={() => (session.replayListShown = false)}
        >
            {#snippet step(replayStep, named)}
                {@render told(replayStep.describedAction, named)}
            {/snippet}
        </ReplayList>
    {/if}
{/if}

<style>
    button {
        flex-shrink: 0;
        padding: 5px 9px;
        border-radius: 6px;
        font-size: 16px;
        font-weight: 600;
        line-height: 1.2;
        white-space: nowrap;
        -webkit-touch-callout: none;
        user-select: none;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    button:disabled {
        opacity: 0.45;
        transition: opacity 0.12s 0.25s;
    }

    .restart {
        padding-inline: 7px;
    }

    .redo svg {
        scale: -1 1;
    }

    svg {
        width: 1.15em;
        height: 1.15em;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    @media (width < 40rem) {
        button {
            padding: 6px 7px;
            font-size: 14.5px;
        }
    }

    button:not(.restart) svg {
        display: none;
    }

    /* Beside the board on a phone held sideways there is room for the arrows alone. */
    @container turn (width < 290px) {
        button:not(.restart) svg {
            display: block;
        }

        span {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: rgb(255 255 255 / 0.16);
        }
    }
</style>
