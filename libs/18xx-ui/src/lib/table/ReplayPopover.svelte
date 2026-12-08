<script lang="ts">
    import {
        spanSeveralPlayers,
        type ReplayPlan,
        type ReplayStep
    } from '@tabletop/frontend-components'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import './actionListPopover.css'
    import { ActionListPopoverWidth, openHeaderPopover } from './headerPopover.js'
    import type { TitleActionDescription } from './historyDescription.js'
    import { describeReplayStep, type ActionRowDisplay } from './replayDescription.js'
    import StepActor from './StepActor.svelte'

    const ListWording = {
        redo: {
            heading: 'Redo undone actions',
            plays: 'Redoes',
            several: 'Click a step to redo through it, or × to skip one',
            single: 'Click to redo',
            dismiss: 'Skip this action'
        },
        replay: {
            heading: 'Replay undone actions',
            plays: 'Replays',
            several: 'Click a step to replay through it',
            single: 'Click to replay',
            dismiss: 'Remove from replay'
        }
    } as const

    // Rendered outside the turn header, so the header's turn-attention colours stay off the panel.
    let {
        session,
        plan,
        list,
        describeAction,
        id,
        anchor,
        disabled,
        onclose
    }: {
        session: EighteenXXSessionView
        plan: ReplayPlan
        list: 'redo' | 'replay'
        describeAction?: TitleActionDescription
        id: string
        anchor: HTMLElement | undefined
        disabled: boolean
        onclose: () => void
    } = $props()

    let hoveredIndex: number | undefined = $derived.by(() => {
        void plan
        return undefined
    })

    const items = $derived(
        plan.steps.map((step) => ({
            step,
            display: describeReplayStep(session, step, describeAction)
        }))
    )
    const wording = $derived(ListWording[list])
    const spansMultiplePlayers = $derived(
        spanSeveralPlayers(plan.steps.map((step) => step.describedAction))
    )
    const hint = $derived.by(() => {
        if (hoveredIndex !== undefined && hoveredIndex > 0) {
            return `${wording.plays} ${hoveredIndex + 1} actions`
        }
        if (plan.runnableCount > 1) return wording.several
        if (plan.runnableCount === 1) return wording.single
        if (plan.resolving) return 'Calculating routes…'
        return 'Waiting for a later step'
    })

    // A manual popover, because releasing a long press on Replay must leave it open.
    function openWhileMounted(element: HTMLDivElement) {
        return openHeaderPopover(element, anchor, ActionListPopoverWidth, onclose)
    }

    function replay(index: number) {
        onclose()
        void session.replayThrough(index)
    }

    function dismiss(actionId: string) {
        session.dismissReplayAction(actionId)
        if (!session.replayPlan && !session.redoPlan) {
            onclose()
        }
    }

    function clear() {
        onclose()
        session.clearReplay()
    }
</script>

{#snippet stepContent(index: number, step: ReplayStep, display: ActionRowDisplay)}
    <span class="step-index">{index + 1}</span>
    <span class="step-body">
        {#if spansMultiplePlayers && step.describedAction.playerId}
            <StepActor {session} playerId={step.describedAction.playerId} />
        {/if}
        <span class="step-text">{display.text}</span>
        {#if step.status === 'runnable' && display.detail}
            <span class="step-detail">{display.detail}</span>
        {:else if step.status === 'resolving'}
            <span class="step-status">Calculating routes…</span>
        {:else if step.status === 'blocked'}
            <span class="step-status">Unavailable</span>
        {/if}
    </span>
    {#if display.price}
        <span class="step-price">{display.price.amount}</span>
    {/if}
{/snippet}

<div
    {id}
    class="action-list-panel replay-panel"
    role="dialog"
    tabindex="-1"
    aria-label={wording.heading}
    popover="manual"
    style:width={`min(${ActionListPopoverWidth}px, calc(100vw - 16px))`}
    {@attach openWhileMounted}
>
    <div class="panel-header">
        <strong>{wording.heading}</strong>
    </div>
    <ol class="steps">
        {#each items as { step, display }, index (step.id)}
            <li
                class="step"
                class:runnable={step.status === 'runnable'}
                class:resolving={step.status === 'resolving'}
                class:blocked={step.status === 'blocked'}
                class:pending={step.status === 'pending'}
                class:in-range={step.status === 'runnable' &&
                    hoveredIndex !== undefined &&
                    index <= hoveredIndex}
            >
                {#if step.status === 'runnable'}
                    <button
                        type="button"
                        class="step-action"
                        {disabled}
                        onmouseenter={() => (hoveredIndex = index)}
                        onmouseleave={() => (hoveredIndex = undefined)}
                        onfocus={() => (hoveredIndex = index)}
                        onblur={() => (hoveredIndex = undefined)}
                        onclick={() => replay(index)}
                    >
                        {@render stepContent(index, step, display)}
                    </button>
                {:else}
                    <div class="step-inactive">
                        {@render stepContent(index, step, display)}
                    </div>
                {/if}
                <button
                    type="button"
                    class="step-dismiss"
                    aria-label={`Remove ${display.text}`}
                    title={wording.dismiss}
                    {disabled}
                    onclick={() => dismiss(step.id)}>×</button
                >
            </li>
        {/each}
    </ol>
    <div class="panel-footer">
        <p class="hint">{hint}</p>
        {#if list === 'replay'}
            <button type="button" class="clear" {disabled} onclick={clear}>Clear</button>
        {/if}
    </div>
</div>

<style>
    .clear {
        flex-shrink: 0;
        padding: 4px 8px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--rail-muted, #786550);
        font: inherit;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        cursor: pointer;
    }
    .clear:hover:enabled {
        background: var(--rail-hover, #0000000d);
        color: inherit;
    }
    .clear:focus-visible,
    .step-dismiss:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 1px;
    }
    .step-inactive {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        align-items: baseline;
        gap: 7px;
        padding: 6px 6px;
        text-align: left;
        opacity: 0.55;
    }
    .step-dismiss:disabled,
    .clear:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .step.blocked .step-inactive,
    .step.resolving .step-inactive {
        opacity: 0.72;
    }
    .step-status {
        font-size: 11px;
        color: var(--rail-muted, #786550);
    }
    .step-dismiss {
        flex-shrink: 0;
        align-self: center;
        display: grid;
        place-items: center;
        min-width: 32px;
        min-height: 32px;
        padding: 0;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--rail-muted, #786550);
        font: inherit;
        font-size: 15px;
        line-height: 1;
        cursor: pointer;
    }
    .step-dismiss:hover:enabled {
        background: var(--rail-hover, #00000014);
        color: inherit;
    }
    @media (pointer: coarse) {
        .step-dismiss {
            min-width: 40px;
            min-height: 40px;
            font-size: 17px;
        }
        .clear {
            padding: 8px 10px;
        }
    }
</style>
