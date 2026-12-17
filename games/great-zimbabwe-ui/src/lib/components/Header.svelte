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
    import { MachineState } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { phaseName, shortPhaseName } from '$lib/utils/phase.js'
    import ActionLine from './cards/ActionLine.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const ended = $derived(
        gameState.result !== undefined || gameState.machineState === MachineState.EndOfGame
    )

    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (ended) return 'End of game'
        if (session.isMyTurn) return 'Your turn'
        return undefined
    })
    const turnPlayerId = $derived(gameState.activePlayerIds[0])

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

    const round = $derived(gameState.rounds.series.length)
    const phaseLine = (name: string) =>
        round === 0 ? name : ended ? `Round ${round}` : `Round ${round} · ${name}`
    const phase = $derived(phaseLine(phaseName(gameState.machineState)))
    const shortPhase = $derived(phaseLine(shortPhaseName(gameState.machineState)))
</script>

<header class="header">
    <span class="titles">
        <span class="turn gz-display">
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
        <span class="phase wide">{phase}</span>
        <span class="phase narrow">{shortPhase}</span>
    </span>
    <span class="spacer"></span>
    <button type="button" class="gz-button quiet cards" onclick={() => session.showCards()}
        >Cards</button
    >
    {#if !ended && (canUndo || session.redoableAction || replayPlan)}
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                class="gz-button quiet restart"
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
            class="gz-button quiet"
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
                    <ActionLine {action} {named} tellsTurnEnd />
                {/snippet}
            </UndoList>
        {/if}
        <button
            bind:this={redoButton}
            type="button"
            class="gz-button quiet"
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
                    <ActionLine action={replayStep.describedAction} {named} tellsTurnEnd />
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
        class="gz-button quiet aid gz-display"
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
        min-height: 46px;
        padding: 4px 12px;
        background: var(--gz-earth);
    }
    .titles {
        display: flex;
        gap: 12px;
        align-items: baseline;
        min-width: 0;
    }
    .turn,
    .phase {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .turn {
        flex-shrink: 0;
        font-size: 22px;
        font-weight: 700;
        color: var(--gz-ochre);
    }
    .turn :global(span) {
        padding: 0;
        font-weight: inherit;
    }
    .phase {
        font-size: 14px;
        font-weight: 600;
        color: var(--gz-bone-dim);
    }
    .spacer {
        flex: 1;
    }
    .header :global(.gz-button) {
        min-height: 32px;
        padding: 3px 12px;
        font-size: 13px;
    }
    .header :global(.gz-button.aid) {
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
    .narrow {
        display: none;
    }
    /* The cards have a column of their own on a wide screen and on a phone; only between the
       two, where there is no room for it, does the header open them. */
    @media (min-width: 1280px), (max-width: 639px) {
        .cards {
            display: none;
        }
    }
    @media (max-width: 639px) {
        .wide {
            display: none;
        }
        .narrow {
            display: inline;
        }
        .header {
            min-height: 42px;
            padding: 3px 8px;
        }
        .titles {
            flex-direction: column;
            align-items: flex-start;
            gap: 0;
            line-height: 1.15;
        }
        .turn {
            flex-shrink: 1;
            max-width: 100%;
            font-size: 17px;
        }
        .phase {
            max-width: 100%;
            font-size: 11.5px;
        }
        .header :global(.gz-button.restart) {
            width: 34px;
            padding: 0;
        }
        .restart svg {
            display: block;
        }
        .restart .label {
            display: none;
        }
    }
</style>
