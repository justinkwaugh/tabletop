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
    import { getTableSession } from '../model/tableContext.svelte.js'
    import PowerCoin from './PowerCoin.svelte'

    // Restart turn, Undo and Redo, which becomes Replay once another move has been made instead.
    // Holding Undo or Redo lists the moves it could take. Undo and Redo keep their place while either
    // can be used, so a press too many never meets the other.
    const session = getTableSession()

    const canUndo = $derived(
        session.hasLocalSelection || session.undoableAction !== undefined || session.showingOwnMove
    )
    const replayPlan = $derived(session.replayPlan)
    const usable = $derived(
        canUndo || session.redoableAction !== undefined || replayPlan !== undefined
    )
    const plan = $derived(replayPlan ?? session.redoPlan)
    const blocked = $derived(session.busy || session.isViewingHistory)
    const listed = $derived(!blocked && plan !== undefined && plan.runnableCount > 0)
    const restart = $derived(session.turnRestart)
    const whose = $derived(
        restart === undefined || restart.target.playerId === session.myPlayer?.id
            ? 'your'
            : `${session.getPlayerName(restart.target.playerId)}'s`
    )

    function capitalized(words: string): string {
        return words.charAt(0).toUpperCase() + words.slice(1)
    }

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

{#snippet move(action: GameAction, named: boolean)}
    {@const factionId = session.actionFactionOf(action)}
    <span>
        {#if named && factionId !== undefined}<b>{session.factionLabel(factionId)}</b>{' '}{/if}
        {#each session.moveCoins(action) as face, index (index)}<svg
                class="coin"
                viewBox="-13 -13 26 26"
                aria-hidden="true"><PowerCoin kind={face} /></svg
            >{/each}{named ? session.moveWords(action) : capitalized(session.moveWords(action))}
    </span>
{/snippet}

<!-- On the page all game for whoever plays, unseen until there is something to undo: these buttons
     listen for touches, and an iPhone restyles the whole page as such a button comes or goes
     (docs/phone-rendering.md). -->
{#if session.myPlayer}
    <div class="reversals" class:usable>
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                class="restart"
                popovertarget={restartId}
                aria-label="Restart turn"
                title="Restart turn"
                disabled={session.busy}
            >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M4.2 10a5.8 5.8 0 1 0 1.9-4.3"></path>
                    <path d="M3 2.6v3.6h3.6"></path>
                </svg>
            </button>
            <RestartTurnConfirm
                id={restartId}
                anchor={restartButton}
                question="Restart {whose} turn?"
                detail="It takes back {whose} last {restart.undoneCount} moves. Redo brings them back."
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
            disabled={!canUndo}
            aria-label="Undo"
            ><span class="said">UNDO</span><svg class="drawn" viewBox="0 0 20 20" aria-hidden="true"
                ><path d="M7.5 4 3.5 8l4 4M3.8 8h8a4.4 4.4 0 0 1 0 8.8H8"></path></svg
            ></button
        >
        {#if undoList.shown}
            <UndoList
                targets={session.undoableTargets}
                id={undoListId}
                anchor={undoButton}
                step={move}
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
            ><span class="said">{replayPlan === undefined ? 'REDO' : 'REPLAY'}</span><svg
                class="drawn"
                viewBox="0 0 20 20"
                aria-hidden="true"
                ><path d="M12.5 4l4 4-4 4M16.2 8h-8a4.4 4.4 0 0 0 0 8.8H12"
                ></path>{#if replayPlan !== undefined}<path d="M8.5 4l4 4-4 4"></path>{/if}</svg
            ></button
        >
        {#if plan !== undefined && session.replayListShown}
            <ReplayList
                {plan}
                list={replayPlan === undefined ? 'redo' : 'replay'}
                id={redoListId}
                anchor={redoButton}
                onclose={() => (session.replayListShown = false)}
            >
                {#snippet step(replayStep, named)}
                    {@render move(replayStep.describedAction, named)}
                {/snippet}
            </ReplayList>
        {/if}
    </div>
{/if}

<style>
    .reversals {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        font-size: 18px;
        /* The lists stand inside the header, itself set in spaced capitals. */
        letter-spacing: normal;
        --header-popover-surface: var(--ct-panel);
        --header-popover-border: 1px solid var(--ct-panel-edge);
        --header-popover-shadow: var(--ct-panel-shadow);
        --header-popover-text: var(--ct-ink);
        --header-popover-dim: var(--ct-ink-quiet);
        --header-popover-accent: var(--ct-gold);
        --header-popover-rule: var(--ct-panel-rule);
        --header-popover-hover: var(--ct-panel-hover);
        --header-popover-size: 14px;
        --header-popover-solid: var(--ct-gold);
        --header-popover-solid-text: var(--ct-panel);
    }

    .reversals:not(.usable) {
        display: none;
    }

    .reversals > button {
        padding: 5px 8px;
        border-radius: 8px;
        line-height: 1;
        letter-spacing: 0.08em;
        white-space: nowrap;
        -webkit-touch-callout: none;
        user-select: none;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    .reversals > button:disabled {
        opacity: 0.4;
        transition: opacity 0.12s 0.25s;
    }

    @media (hover: hover) {
        .reversals > button:not(:disabled):hover {
            background: rgb(239 230 208 / 0.1);
        }
    }

    .drawn {
        display: none;
    }

    .restart svg {
        display: block;
        width: 1em;
        height: 1em;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .coin {
        display: inline-block;
        width: 1.25em;
        height: 1.25em;
        margin-right: 0.3em;
        vertical-align: -0.3em;
    }

    /* Arrows in place of the words, along the panel's heading. */
    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .reversals > button {
            display: grid;
            place-items: center;
            width: 28px;
            height: 24px;
            padding: 0;
            font-size: 14px;
        }
        .said {
            display: none;
        }
        .drawn {
            display: block;
            width: 20px;
            height: 20px;
            fill: none;
            stroke: currentColor;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    }
</style>
