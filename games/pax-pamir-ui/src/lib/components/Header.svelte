<script lang="ts">
    import { onDestroy } from 'svelte'
    import {
        PlayerName,
        ReplayList,
        RestartTurnConfirm,
        UndoList,
        createReplayListTrigger,
        createUndoListTrigger
    } from '@tabletop/frontend-components'
    import { MachineState } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BadalToken from './pieces/BadalToken.svelte'
    import Rupees from './pieces/Rupees.svelte'
    import StoryLine from './story/StoryLine.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const ended = $derived(
        gameState.result !== undefined || gameState.machineState === MachineState.EndOfGame
    )

    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (ended) return 'End of game'
        if (session.isMyTurn && (session.keeping || session.shedding)) {
            return gameState.lastSupreme === undefined ? 'The purge' : 'The honeymoon'
        }
        if (session.isMyTurn) {
            return gameState.turnPlayerId() === session.myPlayerId ? 'Your turn' : 'Your choice'
        }
        return undefined
    })
    const turnPlayerId = $derived(gameState.turnPlayerId() ?? gameState.activePlayerIds[0])

    const canUndo = $derived(session.hasLocalSelection || !!session.undoableAction)

    const headerId = $props.id()
    const undoListId = `${headerId}-undo`
    const redoListId = `${headerId}-redo`
    const restartId = `${headerId}-restart`
    let undoButton: HTMLButtonElement | undefined = $state()
    let redoButton: HTMLButtonElement | undefined = $state()
    let restartButton: HTMLButtonElement | undefined = $state()

    const restart = $derived(session.turnRestart)
    const whose = $derived(
        restart?.target.playerId === session.myPlayerId
            ? 'your'
            : `${session.nameOf(restart?.target.playerId)}’s`
    )
    const replayPlan = $derived(session.replayPlan)
    const listPlan = $derived(replayPlan ?? session.redoPlan)
    const reversalBlocked = $derived(session.busy || session.isViewingHistory)
    const listsSteps = $derived(!reversalBlocked && !!listPlan && listPlan.runnableCount > 0)
    const redoTrigger = createReplayListTrigger(
        () => session,
        () => reversalBlocked
    )
    const undoList = createUndoListTrigger(
        () => session,
        () => reversalBlocked
    )
    onDestroy(() => {
        undoList.destroy()
        redoTrigger.destroy()
    })
</script>

<header class="header">
    <span class="titles">
        <span class="turn">
            {#if title}
                {title}
            {:else if turnPlayerId}
                <PlayerName
                    playerId={turnPlayerId}
                    possessive
                    capitalization="none"
                    backgroundOpacity={0}
                /> turn
            {/if}
        </span>
    </span>
    {#if session.myState && !ended}
        <span class="purse" title="Your rupees"
            ><Rupees count={session.rupeesOf(session.myState.playerId)} size={21} /></span
        >
        {#if session.myState.badal}
            <span class="purse badal" title="Your Badal tokens"
                ><BadalToken count={session.badalOf(session.myState.playerId)} size={19} /></span
            >
        {/if}
    {/if}
    <span class="spacer"></span>
    <button type="button" class="pp-button quiet market" onclick={() => session.openMarket()}
        >Market</button
    >
    {#if !ended && (canUndo || session.redoableAction || replayPlan)}
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                class="pp-button quiet restart"
                popovertarget={restartId}
                aria-label="Restart turn"
                title="Restart turn"
                disabled={session.busy}
            >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M4.2 10a5.8 5.8 0 1 0 1.9-4.3"></path>
                    <path d="M3 2.6v3.6h3.6"></path>
                </svg>
                <span class="label">Restart turn</span>
            </button>
        {/if}
        <button
            bind:this={undoButton}
            type="button"
            class="pp-button quiet"
            aria-haspopup={undoList.offered ? 'dialog' : undefined}
            aria-expanded={undoList.offered ? undoList.shown : undefined}
            aria-controls={undoList.shown ? undoListId : undefined}
            {...undoList.handlers}
            disabled={!canUndo || (session.busy && !session.hasLocalSelection)}>Undo</button
        >
        {#if undoList.shown}
            <UndoList
                targets={session.undoableTargets}
                id={undoListId}
                anchor={undoButton}
                width={360}
                onclose={() => undoList.close()}
            >
                {#snippet step(action, named)}
                    <StoryLine {action} {named} />
                {/snippet}
            </UndoList>
        {/if}
        <button
            bind:this={redoButton}
            type="button"
            class="pp-button quiet"
            aria-haspopup={listsSteps ? 'dialog' : undefined}
            aria-expanded={listsSteps ? session.replayListShown : undefined}
            aria-controls={session.replayListShown ? redoListId : undefined}
            {...redoTrigger.handlers}
            disabled={replayPlan ? !listsSteps : reversalBlocked || !session.redoableAction}
            >{replayPlan ? 'Replay' : 'Redo'}</button
        >
        {#if listPlan && session.replayListShown}
            <ReplayList
                plan={listPlan}
                list={replayPlan ? 'replay' : 'redo'}
                id={redoListId}
                anchor={redoButton}
                width={360}
                onclose={() => (session.replayListShown = false)}
            >
                {#snippet step(replayStep, named)}
                    <StoryLine action={replayStep.describedAction} {named} />
                {/snippet}
            </ReplayList>
        {/if}
        {#if restart}
            <RestartTurnConfirm
                id={restartId}
                anchor={restartButton}
                question="Restart {whose} turn?"
                detail="It takes back {whose} last {restart.undoneCount} actions. Redo brings them back."
                disabled={session.busy}
                onconfirm={() => session.restartTurn()}
            />
        {/if}
    {/if}
    <button
        type="button"
        class="pp-button quiet aid"
        aria-label="Player aid"
        aria-haspopup="dialog"
        onclick={() => (session.aidOpen = true)}>?</button
    >
</header>

<style>
    .header {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-shrink: 0;
        min-height: 54px;
        padding: 8px 12px 6px;
        border-bottom: 1px solid var(--pp-edge);
        background: var(--pp-night);
    }
    .titles {
        display: flex;
        gap: 12px;
        align-items: baseline;
        min-width: 0;
    }
    .turn {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        flex-shrink: 0;
        font-family: var(--pp-display);
        font-size: 21px;
        font-weight: 400;
        color: var(--pp-ivory);
    }
    .turn :global(span) {
        padding: 0;
        font-weight: inherit;
    }
    .purse {
        flex-shrink: 0;
    }
    .spacer {
        flex: 1;
    }
    .header :global(.pp-button) {
        min-height: 32px;
        padding: 3px 12px;
        font-size: 14px;
    }
    .header :global(.pp-button.aid) {
        width: 32px;
        height: 32px;
        padding: 0;
        border-radius: 50%;
        font-size: 17px;
    }
    .restart svg {
        display: none;
        width: 17px;
        height: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    /* The market has a column of its own on a wide screen and on a phone; only between the
       two, where there is no room for it, does the header open it. */
    @media (min-width: 1280px), (max-width: 639px) {
        .market {
            display: none;
        }
    }
    @media (max-width: 639px) {
        .header {
            gap: 6px;
            min-height: 42px;
            padding: 3px 8px;
        }
        .header :global(.pp-button) {
            padding: 3px 9px;
        }
        .turn {
            flex-shrink: 1;
            max-width: 100%;
            font-size: 17px;
        }
        .header :global(.pp-button.restart) {
            width: 34px;
            padding: 0;
        }
        .restart svg {
            display: block;
        }
        .restart .label,
        .badal {
            display: none;
        }
    }
</style>
