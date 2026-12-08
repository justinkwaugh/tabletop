<script lang="ts">
    import {
        PlayerName,
        closeOnOutsidePressOrEscape,
        spanSeveralPlayers,
        type ReplayPlan,
        type ReplayStep
    } from '@tabletop/frontend-components'
    import { isSubmitPlan } from '@tabletop/dicke-kartoffeln'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describePlan } from '$lib/utils/describe.js'

    const ListWording = {
        redo: { heading: 'Redo undone plans', dismiss: 'Skip this plan' },
        replay: { heading: 'Replay undone plans', dismiss: 'Remove from the list' }
    } as const

    let {
        plan,
        list,
        id,
        anchor,
        onclose
    }: {
        plan: ReplayPlan
        list: 'redo' | 'replay'
        id: string
        anchor: HTMLElement | undefined
        onclose: () => void
    } = $props()

    const gameSession = getGameSession()
    const wording = $derived(ListWording[list])

    const spansSeveralFarmers = $derived(spanSeveralPlayers(plan.steps.map((step) => step.action)))
    // Farmers sharing one screen have not seen what the others sealed.
    const sealedFromHolder = (step: ReplayStep) =>
        gameSession.game.hotseat && step.action.playerId !== gameSession.myPlayerId
    const steps = $derived(
        plan.steps.map((step) => {
            const text = !isSubmitPlan(step.action)
                ? step.action.type
                : sealedFromHolder(step)
                  ? 'sealed plan'
                  : describePlan(step.action.plan)
            return { step, text: text.charAt(0).toUpperCase() + text.slice(1) }
        })
    )

    // The top layer has no header to sit under, so the list is placed below its button as it opens.
    // A manual popover, because a list opened by holding its button must outlast the release.
    function openWhileMounted(panel: HTMLDivElement) {
        if (anchor) {
            const bounds = anchor.getBoundingClientRect()
            panel.style.top = `${bounds.bottom + 6}px`
            panel.style.right = `${Math.max(8, window.innerWidth - bounds.right)}px`
        }
        panel.showPopover()
        return closeOnOutsidePressOrEscape(panel, anchor, onclose)
    }

    function replay(index: number) {
        onclose()
        void gameSession.replayThrough(index)
    }
</script>

{#snippet farmer(playerId: string | undefined)}
    {#if spansSeveralFarmers && playerId}
        <span class="farmer"><PlayerName {playerId} /></span>
    {/if}
{/snippet}

<div
    {id}
    class="replay-list"
    popover="manual"
    role="dialog"
    aria-label={wording.heading}
    {@attach openWhileMounted}
>
    <div class="title">{wording.heading}</div>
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
                        <span>
                            {@render farmer(step.action.playerId)}
                            {text}
                        </span>
                    </button>
                {:else}
                    <div class="plan">
                        <span class="number">{index + 1}</span>
                        <span>
                            {@render farmer(step.action.playerId)}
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
                    title={wording.dismiss}
                    disabled={gameSession.busy}
                    onclick={() => gameSession.dismissReplayAction(step.id)}>×</button
                >
            </li>
        {/each}
    </ol>
    {#if list === 'replay'}
        <div class="footer">
            <button
                type="button"
                class="clear"
                disabled={gameSession.busy}
                onclick={() => gameSession.clearReplay()}>Clear</button
            >
        </div>
    {/if}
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

    .status,
    .farmer {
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
