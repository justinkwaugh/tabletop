<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import './actionListPopover.css'
    import { ActionListPopoverWidth, openHeaderPopover } from './headerPopover.js'
    import type { TitleActionDescription } from './historyDescription.js'
    import { describeActionRow } from './replayDescription.js'

    // Rendered outside the turn header, so the header's turn-attention colours stay off the panel.
    let {
        session,
        targets,
        describeAction,
        id,
        anchor,
        disabled,
        onclose
    }: {
        session: EighteenXXSessionView
        targets: readonly GameAction[]
        describeAction?: TitleActionDescription
        id: string
        anchor: HTMLElement | undefined
        disabled: boolean
        onclose: () => void
    } = $props()

    let hoveredIndex: number | undefined = $derived.by(() => {
        void targets
        return undefined
    })

    const spansMultiplePlayers = $derived(
        new Set(targets.map((action) => action.playerId)).size > 1
    )
    const items = $derived(
        targets.map((action) => ({
            action,
            display: describeActionRow(session, action, describeAction)
        }))
    )
    const hint = $derived.by(() => {
        if (hoveredIndex === 0) return 'Undoes 1 action'
        if (hoveredIndex !== undefined && hoveredIndex > 0) {
            return `Undoes ${hoveredIndex + 1} actions`
        }
        return 'Click an action to undo through it'
    })

    // A manual popover, because releasing the long press on Undo must leave it open.
    function openWhileMounted(element: HTMLDivElement) {
        return openHeaderPopover(element, anchor, ActionListPopoverWidth, onclose)
    }

    function undoThrough(target: GameAction) {
        onclose()
        void session.undoCommittedAction(target)
    }
</script>

<div
    {id}
    class="action-list-panel undo-panel"
    role="dialog"
    tabindex="-1"
    aria-label="Undo actions"
    popover="manual"
    style:width={`min(${ActionListPopoverWidth}px, calc(100vw - 16px))`}
    {@attach openWhileMounted}
>
    <div class="panel-header">
        <strong>Undo actions</strong>
    </div>
    <ol class="steps">
        {#each items as { action, display }, index (action.id)}
            <li class="step" class:in-range={hoveredIndex !== undefined && index <= hoveredIndex}>
                <button
                    type="button"
                    class="step-action"
                    {disabled}
                    onmouseenter={() => (hoveredIndex = index)}
                    onmouseleave={() => (hoveredIndex = undefined)}
                    onfocus={() => (hoveredIndex = index)}
                    onblur={() => (hoveredIndex = undefined)}
                    onclick={() => undoThrough(action)}
                >
                    <span class="step-index">{index + 1}</span>
                    <span class="step-body">
                        {#if spansMultiplePlayers && action.playerId}
                            <span class="step-actor">
                                <span
                                    class="player-dot"
                                    style:background={session.playerColorValue(action.playerId)}
                                    aria-hidden="true"
                                ></span>
                                <span>{session.getPlayerName(action.playerId)}</span>
                            </span>
                        {/if}
                        <span class="step-text">{display.text}</span>
                        {#if display.detail}
                            <span class="step-detail">{display.detail}</span>
                        {/if}
                    </span>
                    {#if display.price}
                        <span class="step-price">{display.price.amount}</span>
                    {/if}
                </button>
            </li>
        {/each}
    </ol>
    <div class="panel-footer">
        <p class="hint">{hint}</p>
    </div>
</div>

<style>
    .step-actor {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        color: var(--rail-muted, #786550);
    }
    .player-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex-shrink: 0;
    }
</style>
