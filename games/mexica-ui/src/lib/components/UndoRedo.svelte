<script lang="ts">
    import { onDestroy } from 'svelte'
    import type { GameAction } from '@tabletop/common'
    import {
        createReplayListTrigger,
        createUndoListTrigger,
        ReplayList,
        UndoList
    } from '@tabletop/frontend-components'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    // Undo and, beside it, Redo, which becomes Replay once another move has been made instead.
    // Holding either lists the moves it could take. Both keep their place while either can be used,
    // so a press too many never meets the other.
    let { wide }: { wide: boolean } = $props()

    const session = getGameSession()

    const canUndo = $derived(session.hasLocalSelection || session.undoableAction !== undefined)
    const replayPlan = $derived(session.replayPlan)
    const usable = $derived(
        canUndo || session.redoableAction !== undefined || replayPlan !== undefined
    )
    const plan = $derived(replayPlan ?? session.redoPlan)
    const blocked = $derived(session.busy || session.isViewingHistory)
    const listed = $derived(!blocked && plan !== undefined && plan.runnableCount > 0)

    const id = $props.id()
    const undoListId = `${id}-undo`
    const redoListId = `${id}-redo`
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

<!-- On the page all through your turn, unseen until there is something to undo: End turn above it
     stays put, and picking up a tool, which makes it useful, costs an iPhone no long frame. -->
{#if usable || session.isActing}
    <div class="pair" class:wide class:usable>
        <button
            bind:this={undoButton}
            type="button"
            aria-haspopup={undoList.offered ? 'dialog' : undefined}
            aria-expanded={undoList.offered ? undoList.shown : undefined}
            aria-controls={undoList.shown ? undoListId : undefined}
            {...undoList.handlers}
            disabled={!canUndo}>{@render arrow()}Undo</button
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
            class="redo"
            aria-haspopup={listed ? 'dialog' : undefined}
            aria-expanded={listed ? session.replayListShown : undefined}
            aria-controls={session.replayListShown ? redoListId : undefined}
            {...redoList.handlers}
            disabled={replayPlan === undefined
                ? blocked || session.redoableAction === undefined
                : !listed}>{replayPlan === undefined ? 'Redo' : 'Replay'}{@render arrow()}</button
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
    .pair {
        display: flex;
        justify-content: center;
    }

    .pair:not(.usable) {
        visibility: hidden;
    }

    .pair.wide {
        gap: 2px;
    }

    button {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 5px 7px;
        border-radius: 5px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
        -webkit-touch-callout: none;
        user-select: none;
    }

    .wide button {
        padding: 4px 5px;
        font-size: 18px;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    button:disabled {
        opacity: 0.4;
        transition: opacity 0.12s 0.25s;
    }

    svg {
        display: none;
        width: 1em;
        height: 1em;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .redo svg {
        scale: -1 1;
    }

    @container (width >= 1000px) {
        .wide button {
            padding: 4px 8px;
        }

        .wide svg {
            display: block;
        }
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: var(--mx-panel-hover);
        }
    }
</style>
