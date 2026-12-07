<script lang="ts">
    import type { ReplayPlan, ReplayStep } from '@tabletop/frontend-components'
    import { popoverBelowEnd } from '../presentation/popoverPlacement.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import type { TitleActionDescription } from './historyDescription.js'
    import { describeReplayStep, type ReplayStepDisplay } from './replayDescription.js'

    // Rendered outside the turn header, so the header's turn-attention colours stay off the panel.
    let {
        session,
        plan,
        describeAction,
        id,
        anchor,
        open = $bindable(false)
    }: {
        session: EighteenXXSessionView
        plan: ReplayPlan
        describeAction?: TitleActionDescription
        id: string
        anchor: HTMLElement | undefined
        open?: boolean
    } = $props()

    const width = 320
    let panel: HTMLDivElement | undefined = $state()
    let bounds = $state({ right: 0, top: 0 })
    let hoveredIndex: number | undefined = $derived.by(() => {
        void plan
        return undefined
    })

    const blocked = $derived(
        session.busy || session.updatingVisibleState || session.isViewingHistory
    )
    const items = $derived(
        plan.steps.map((step) => ({
            step,
            display: describeReplayStep(session, step, describeAction)
        }))
    )
    const hint = $derived.by(() => {
        if (hoveredIndex !== undefined && hoveredIndex > 0) {
            return `Replays ${hoveredIndex + 1} actions`
        }
        if (plan.runnableCount > 1) return 'Click a step to replay through it'
        if (plan.runnableCount === 1) return 'Click to replay'
        if (plan.resolving) return 'Calculating routes…'
        return 'Waiting for a later step'
    })

    function prepare(event: ToggleEvent) {
        open = event.newState === 'open'
        hoveredIndex = undefined
        if (open && anchor) bounds = popoverBelowEnd(anchor, width)
    }

    function replay(index: number) {
        panel?.hidePopover()
        void session.replayThrough(index)
    }

    function dismiss(actionId: string) {
        session.dismissReplayAction(actionId)
        if (!session.replayPlan) {
            panel?.hidePopover()
        }
    }

    function clear() {
        panel?.hidePopover()
        session.clearReplay()
    }
</script>

{#snippet stepContent(index: number, step: ReplayStep, display: ReplayStepDisplay)}
    <span class="step-index">{index + 1}</span>
    <span class="step-body">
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
    bind:this={panel}
    class="replay-panel"
    role="dialog"
    aria-label="Replay undone actions"
    popover="auto"
    onbeforetoggle={prepare}
    style:right={`${bounds.right}px`}
    style:top={`${bounds.top}px`}
    style:width={`min(${width}px, calc(100vw - 16px))`}
>
    <div class="panel-header">
        <strong>Replay undone actions</strong>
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
                        disabled={blocked}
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
                    title="Remove from replay"
                    disabled={blocked}
                    onclick={() => dismiss(step.id)}>×</button
                >
            </li>
        {/each}
    </ol>
    <div class="panel-footer">
        <p class="hint">{hint}</p>
        <button type="button" class="clear" disabled={blocked} onclick={clear}>Clear</button>
    </div>
</div>

<style>
    .replay-panel {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 10px 10px 8px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 8px;
        background: var(--rail-surface-raised, #fffaf3);
        color: var(--rail-text, #5e4937);
        box-shadow: 0 6px 18px var(--rail-shadow, #00000033);
        font-size: 12.5px;
        line-height: 1.35;
        font-variant-numeric: tabular-nums;
    }
    .panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 2px 6px;
        border-bottom: 1px solid var(--rail-border, #d8cbb8);
    }
    .panel-header strong {
        font-size: 11px;
        font-weight: 650;
        text-transform: uppercase;
        letter-spacing: 0.06em;
    }
    .panel-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 6px 2px 0;
        padding-top: 6px;
        border-top: 1px solid var(--rail-border, #e5dac9);
    }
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
    .step-action:focus-visible,
    .step-dismiss:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 1px;
    }
    .steps {
        margin: 6px 0 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: min(320px, 50vh);
        overflow-y: auto;
    }
    .step {
        display: flex;
        align-items: stretch;
        gap: 4px;
        border-radius: 5px;
    }
    .step.in-range {
        background: var(--rail-hover, #efe7db);
    }
    .step-action,
    .step-inactive {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        align-items: baseline;
        gap: 7px;
        padding: 6px 6px;
        text-align: left;
    }
    .step-action {
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .step-action:disabled,
    .step-dismiss:disabled,
    .clear:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .step-inactive {
        opacity: 0.55;
    }
    .step.blocked .step-inactive,
    .step.resolving .step-inactive {
        opacity: 0.72;
    }
    .step-index {
        flex-shrink: 0;
        min-width: 14px;
        font-size: 11px;
        color: var(--rail-muted, #786550);
        text-align: right;
    }
    .step-body {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
    }
    .step-text {
        overflow-wrap: anywhere;
    }
    .step-detail,
    .step-status {
        font-size: 11px;
        color: var(--rail-muted, #786550);
    }
    .step-price {
        flex-shrink: 0;
        font-weight: 600;
        white-space: nowrap;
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
    .hint {
        margin: 0;
        font-size: 11px;
        color: var(--rail-muted, #786550);
    }
</style>
