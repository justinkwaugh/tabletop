<script lang="ts">
    import type { ReplayPlan } from '@tabletop/frontend-components'
    import { isSubmitPlan } from '@tabletop/dicke-kartoffeln'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describePlan } from '$lib/utils/describe.js'

    let { plan, id, anchor }: { plan: ReplayPlan; id: string; anchor: HTMLElement | undefined } =
        $props()

    const gameSession = getGameSession()

    let panel: HTMLDivElement | undefined = $state()

    const steps = $derived(
        plan.steps.map((step) => {
            const text = isSubmitPlan(step.action) ? describePlan(step.action.plan) : step.action.type
            return { step, text: text.charAt(0).toUpperCase() + text.slice(1) }
        })
    )

    // The top layer has no header to sit under, so the list is placed below its button as it opens.
    function placeUnderAnchor(event: ToggleEvent) {
        if (event.newState !== 'open' || !panel || !anchor) {
            return
        }
        const bounds = anchor.getBoundingClientRect()
        panel.style.top = `${bounds.bottom + 6}px`
        panel.style.right = `${Math.max(8, window.innerWidth - bounds.right)}px`
    }

    function replay(index: number) {
        panel?.hidePopover()
        void gameSession.replayThrough(index)
    }
</script>

<div
    bind:this={panel}
    {id}
    class="replay-list"
    popover="auto"
    role="dialog"
    aria-label="Replay undone plans"
    onbeforetoggle={placeUnderAnchor}
>
    <div class="title">Replay undone plans</div>
    <ol>
        {#each steps as { step, text }, index (step.id)}
            <li class:waiting={step.status !== 'runnable'}>
                {#if step.status === 'runnable'}
                    <button
                        type="button"
                        class="plan"
                        disabled={gameSession.busy}
                        onclick={() => replay(index)}
                    >
                        <span class="number">{index + 1}</span>
                        <span>{text}</span>
                    </button>
                {:else}
                    <div class="plan">
                        <span class="number">{index + 1}</span>
                        <span>
                            {text}
                            <span class="status"
                                >{step.status === 'blocked' ? 'not possible now' : 'later'}</span
                            >
                        </span>
                    </div>
                {/if}
                <button
                    type="button"
                    class="dismiss"
                    aria-label={`Remove: ${text}`}
                    title="Remove from the list"
                    disabled={gameSession.busy}
                    onclick={() => gameSession.dismissReplayAction(step.id)}>×</button
                >
            </li>
        {/each}
    </ol>
    <div class="footer">
        <button
            type="button"
            class="clear"
            disabled={gameSession.busy}
            onclick={() => gameSession.clearReplay()}>Clear</button
        >
    </div>
</div>

<style>
    .replay-list {
        position: fixed;
        inset: auto;
        margin: 0;
        width: min(340px, calc(100vw - 16px));
        max-height: min(70vh, 420px);
        overflow-y: auto;
        border: 2px solid #6e3b1c;
        border-radius: 10px;
        padding: 8px;
        background: #fff6dc;
        color: #3d2410;
        font-family: 'Kartoffeln Typewriter', 'Courier New', monospace;
        font-size: 15px;
    }

    .title {
        padding: 2px 6px 6px;
        border-bottom: 1px solid rgba(110, 59, 28, 0.35);
        color: #6e3b1c;
        font-size: 13px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    ol {
        margin: 4px 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        align-items: center;
        gap: 2px;
    }

    .plan {
        display: flex;
        flex: 1 1 auto;
        min-width: 0;
        align-items: baseline;
        gap: 8px;
        border-radius: 6px;
        padding: 6px;
        text-align: left;
        line-height: 1.25;
    }

    .waiting .plan {
        color: rgba(61, 36, 16, 0.6);
    }

    .number {
        flex-shrink: 0;
        min-width: 1.2em;
        color: #6e3b1c;
    }

    .status {
        display: block;
        font-size: 12px;
    }

    .dismiss {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        border-radius: 6px;
        color: #6e3b1c;
        font-size: 18px;
        line-height: 1;
    }

    .footer {
        display: flex;
        justify-content: flex-end;
        border-top: 1px solid rgba(110, 59, 28, 0.35);
        padding-top: 6px;
    }

    .clear {
        border-radius: 6px;
        padding: 4px 10px;
        color: #6e3b1c;
        font-size: 13px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    button.plan:hover:enabled,
    .dismiss:hover:enabled,
    .clear:hover:enabled {
        background: rgba(110, 59, 28, 0.12);
    }

    button:disabled {
        opacity: 0.35;
    }

    @media (pointer: coarse) {
        .dismiss {
            width: 40px;
            height: 40px;
        }

        .clear {
            padding: 8px 12px;
        }
    }
</style>
