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
    import { MachineState } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/utils/phase.js'
    import ActionLine from './ActionLine.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const ended = $derived(
        gameState.result !== undefined || gameState.machineState === MachineState.EndOfGame
    )

    const active = $derived(gameState.activePlayerIds)
    const title = $derived.by(() => {
        if (session.isViewingHistory) return 'History'
        if (ended) return 'End of game'
        if (session.isMyTurn) return active.length > 1 ? 'Your call' : 'Your turn'
        if (active.length > 1) return 'Everyone decides'
        return undefined
    })
    const turnPlayerId = $derived(active[0])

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

    const round = $derived(session.round)
    const phase = $derived.by(() => {
        const name = PHASE_NAMES[gameState.machineState]
        if (ended) return round > 0 ? `After ${round} turns` : ''
        return round === 0 ? `Opening · ${name}` : `Turn ${round} · ${name}`
    })
</script>

<header class="header">
    <span class="titles">
        <span class="turn fc-script">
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
        <span class="phase fc-caps">{phase}</span>
    </span>
    <span class="spacer"></span>
    {#if !ended && (canUndo || session.redoableAction || replayPlan)}
        {#if restart}
            <button
                bind:this={restartButton}
                type="button"
                class="fc-button quiet restart"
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
            class="fc-button quiet"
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
                    <ActionLine {action} {named} />
                {/snippet}
            </UndoList>
        {/if}
        <button
            bind:this={redoButton}
            type="button"
            class="fc-button quiet"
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
                    <ActionLine action={replayStep.describedAction} {named} />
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
        class="fc-button quiet menu"
        aria-haspopup="dialog"
        aria-label="Menu card: staff and milestones"
        onclick={() => (session.aidOpen = 'staff')}
    >
        <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 2.5h12v15H4z"></path>
            <path d="M7 6.5h6M7 10h6M7 13.5h3.5"></path>
        </svg>
        <span class="label">Menu</span>
    </button>
</header>

<style>
    .header {
        display: flex;
        gap: 8px;
        align-items: center;
        min-height: 50px;
        padding: 4px 12px;
        background: var(--fc-ink);
        color: var(--fc-paper);
    }
    .titles {
        display: flex;
        gap: 14px;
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
        padding: 0 4px 0 0;
        font-size: 27px;
        line-height: 1.25;
        color: var(--fc-mustard);
    }
    .turn :global(span) {
        padding: 0;
        font-weight: inherit;
    }
    .phase {
        font-size: 15px;
        font-weight: 600;
        color: var(--fc-paper);
    }
    .spacer {
        flex: 1;
    }
    .header :global(.fc-button) {
        min-height: 32px;
        padding: 3px 13px;
        border-color: var(--fc-paper);
        box-shadow: none;
        background: transparent;
        color: var(--fc-paper);
        font-size: 14.5px;
    }
    .header :global(.fc-button:disabled) {
        border-color: var(--fc-paper);
        background: transparent;
        color: var(--fc-paper);
        opacity: 0.4;
    }
    .header :global(.fc-button.menu) {
        background: var(--fc-mustard);
        border-color: var(--fc-mustard);
        color: var(--fc-ink);
    }
    svg {
        width: 17px;
        height: 17px;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .restart svg {
        display: none;
    }
    @media (max-width: 639px) {
        .header {
            min-height: 44px;
            padding: 3px 8px;
            gap: 6px;
        }
        .titles {
            flex-direction: column;
            align-items: flex-start;
            gap: 0;
            line-height: 1.1;
        }
        .turn {
            flex-shrink: 1;
            max-width: 100%;
            font-size: 20px;
            line-height: 1.15;
        }
        .phase {
            max-width: 100%;
            font-size: 11.5px;
        }
        .header :global(.fc-button) {
            padding: 3px 10px;
            font-size: 13.5px;
        }
        .header :global(.fc-button.restart),
        .header :global(.fc-button:disabled) {
            border-color: var(--fc-paper);
            background: transparent;
            color: var(--fc-paper);
            opacity: 0.4;
        }
        .header :global(.fc-button.menu) {
            width: 34px;
            padding: 0;
        }
        .restart svg {
            display: block;
        }
        .label {
            display: none;
        }
    }
</style>
