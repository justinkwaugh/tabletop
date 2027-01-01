<script lang="ts">
    import { onDestroy } from 'svelte'
    import { fade } from 'svelte/transition'
    import { Color } from '@tabletop/common'
    import { createReplayListTrigger, PlayerName, ReplayList } from '@tabletop/frontend-components'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import HistoryEntryLine from './HistoryEntryLine.svelte'

    const session = getGameSession()
    const playerId = $derived(
        session.gameState.result !== undefined
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.turnManager.currentTurn()?.playerId
    )
    const dragon = $derived(playerId !== undefined && session.sideOf(playerId) === Color.Black)
    const canUndo = $derived(session.hasLocalSelection || session.undoableAction !== undefined)

    // Redo, beside Undo, becomes Replay once another move has been made instead; holding it lists
    // the moves it would play again. Both keep their place while either can be used, so a press too
    // many never meets the other.
    const replayPlan = $derived(session.replayPlan)
    const usable = $derived(
        canUndo || session.redoableAction !== undefined || replayPlan !== undefined
    )
    const plan = $derived(replayPlan ?? session.redoPlan)
    const blocked = $derived(session.busy || session.isViewingHistory)
    const listed = $derived(!blocked && plan !== undefined && plan.runnableCount > 0)
    const id = $props.id()
    const redoListId = `${id}-redo`
    let redoButton: HTMLButtonElement | undefined = $state()
    const redoList = createReplayListTrigger(
        () => session,
        () => blocked
    )
    onDestroy(() => redoList.destroy())
</script>

{#snippet arrow()}<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 14 4 9l5-5"></path>
        <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"></path>
    </svg>{/snippet}

<!-- In neither board's colours, so it sits as well over either. Whose turn it is is set into its
     top edge, and Undo with Redo beside it take the place of its right-hand stud. -->
<div class="action-card" class:dragon>
    <span class="notice">
        <span class="notice-grid">
            {#if session.isViewingHistory}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>HISTORY</span>
            {:else if session.gameState.result}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>END OF GAME</span>
            {:else if !session.isMyTurn}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }} class="whose">
                    <PlayerName
                        {playerId}
                        capitalization="uppercase"
                        possessive={true}
                        additionalClasses="tracking-[inherit]"
                    />
                    <span>TURN</span>
                </span>
            {:else}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>YOUR TURN</span>
            {/if}
        </span>
    </span>
    <span class="end left"><span class="stud" aria-hidden="true"></span></span>
    <ActionPanel />
    <span class="end right">
        {#if usable}
            <span class="reversal" in:fade={{ duration: 150 }}>
                <button
                    type="button"
                    aria-label="Undo"
                    title="Undo"
                    disabled={!canUndo}
                    onclick={() => session.undo()}>{@render arrow()}</button
                >
                <button
                    bind:this={redoButton}
                    type="button"
                    class="redo"
                    aria-label={replayPlan === undefined ? 'Redo' : 'Replay'}
                    title={replayPlan === undefined ? 'Redo' : 'Replay'}
                    aria-haspopup={listed ? 'dialog' : undefined}
                    aria-expanded={listed ? session.replayListShown : undefined}
                    aria-controls={session.replayListShown ? redoListId : undefined}
                    class:replay={replayPlan !== undefined}
                    {...redoList.handlers}
                    disabled={replayPlan === undefined
                        ? blocked || session.redoableAction === undefined
                        : !listed}>{@render arrow()}</button
                >
            </span>
            {#if plan !== undefined && session.replayListShown}
                <ReplayList
                    {plan}
                    list={replayPlan === undefined ? 'redo' : 'replay'}
                    id={redoListId}
                    anchor={redoButton}
                    width={320}
                    onclose={() => (session.replayListShown = false)}
                >
                    {#snippet step(replayStep)}
                        {#each historyEntries([replayStep.describedAction], session.seating) as entry (entry.id)}
                            <HistoryEntryLine {entry} />
                        {/each}
                    {/snippet}
                </ReplayList>
            {/if}
        {:else}
            <span class="stud" aria-hidden="true"></span>
        {/if}
    </span>
</div>

<style>
    .action-card {
        --inlay: var(--kv-inlay);
        --accent: var(--kv-accent);
        position: relative;
        width: calc(100% - 16px);
        max-width: 640px;
        margin: 9px auto 4px;
        border-radius: 3px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 4px #24201c,
            inset 0 0 0 5px var(--inlay),
            0 3px 0 #0b0a09,
            0 6px 14px rgb(0 0 0 / 0.55);
        font-family: var(--kv-serif);
        --header-popover-border: 1px solid #0b0a09;
        --header-popover-radius: 4px;
        --header-popover-surface: var(--kv-stone);
        --header-popover-shadow: var(--kv-panel-shadow);
        --header-popover-text: var(--kv-ink);
        --header-popover-dim: var(--kv-ink-quiet);
        --header-popover-rule: var(--kv-panel-rule);
        --header-popover-hover: var(--kv-panel-hover);
        --header-popover-accent: var(--accent);
        --header-popover-font: var(--kv-serif);
        --header-popover-size: 15px;
        --header-popover-heading-font: var(--kv-serif);
        --header-popover-button-surface: var(--kv-panel-inset);
        --header-popover-button-text: var(--kv-ink);
    }

    /* Crimson is dark on dark stone: the Dragon's is a brighter red, the names in it lifted on a
       faint glow of their own. */
    .action-card.dragon {
        --inlay: #b3262a;
        --accent: #ff5a4c;
    }

    /* A small plate let into the card's top edge, framed as the card is. */
    .notice {
        position: absolute;
        top: 0;
        right: 28px;
        left: 28px;
        z-index: 1;
        width: fit-content;
        margin-inline: auto;
        padding: 2px 10px 1px;
        border-radius: 2px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px var(--inlay),
            0 0 0 2px #0b0a09;
        color: var(--kv-ink);
        font-family: var(--kv-sans, inherit);
        font-size: 11px;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: 0.16em;
        white-space: nowrap;
        transform: translateY(-55%);
    }

    .notice-grid {
        display: grid;
    }

    .notice-grid > * {
        grid-area: 1 / 1;
        justify-self: center;
        min-width: 0;
        max-width: 100%;
    }

    /* A long name gives way to an ellipsis, keeping TURN. */
    .whose {
        display: inline-flex;
        gap: 0.35em;
    }

    .whose :global(> :first-child) {
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    /* Clear of the plate in the top edge, and alike either side of Undo and Redo. */
    .action-card :global(.panel) {
        padding: 9px 78px 5px;
        font-size: 19px;
        letter-spacing: 0.03em;
    }

    .action-card :global(.panel b),
    .action-card :global(.panel .cell) {
        color: var(--accent);
    }

    .action-card.dragon :global(.panel b),
    .action-card.dragon :global(.panel .cell) {
        text-shadow:
            0 0 1px #000,
            0 0 8px rgb(255 70 50 / 0.45);
    }

    .end {
        position: absolute;
        top: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        color: var(--accent);
        transform: translateY(-50%);
    }

    /* Centred where the studs stand, clear of the frame. */
    .end.left {
        left: 12px;
    }

    .end.right {
        right: 12px;
    }

    .stud {
        width: 9px;
        height: 9px;
        background: var(--accent);
        transform: rotate(45deg);
        box-shadow:
            0 0 0 2px #151311,
            0 0 0 3px rgb(255 255 255 / 0.08);
    }

    /* Undo and Redo stand together where the right-hand stud would, the stud's place the middle of
       the pair's right half. */
    .end.right {
        width: auto;
        min-width: 30px;
    }

    .reversal {
        display: flex;
        gap: 4px;
    }

    .reversal button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 9999px;
        color: var(--accent);
        box-shadow: inset 0 0 0 1.5px currentColor;
        -webkit-touch-callout: none;
        user-select: none;
    }

    /* Dimmed only once it has been off for longer than an Undo is shown, so Redo does not blink
       between presses. */
    .reversal button:disabled {
        opacity: 0.35;
        transition: opacity 0.12s 0.25s;
    }

    .reversal svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .redo svg {
        scale: -1 1;
    }

    @media (hover: hover) {
        .reversal button:not(:disabled):hover {
            background: color-mix(in srgb, currentColor 14%, transparent);
        }
    }

    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .action-card :global(.panel) {
            padding: 9px 70px 5px;
            font-size: 16px;
        }

        .reversal {
            gap: 3px;
        }

        .reversal button {
            width: 26px;
            height: 26px;
        }

        .end.left {
            left: 10px;
        }

        .end.right {
            right: 10px;
        }
    }
</style>
