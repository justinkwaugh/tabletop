<script lang="ts" module>
    export type ReplayListKind = 'redo' | 'replay'
    export type ReplayListWording = Record<ReplayListKind, { heading: string; dismiss: string }>

    const UpTo: ReplayListWording = {
        redo: { heading: 'Redo up to', dismiss: 'Leave this one out' },
        replay: { heading: 'Replay up to', dismiss: 'Remove from the list' }
    }
</script>

<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/gameSessionContext.js'
    import type { ReplayPlan, ReplayStep } from '$lib/model/gameRedo.js'
    import { spanSeveralPlayers } from '$lib/utils/actionPlayers.js'
    import { closeOnOutsidePressOrEscape } from '$lib/utils/holdPopover.js'
    import { popoverBelowEnd } from '$lib/utils/popoverPlacement.js'

    // The steps a Redo or a Replay holds, under the button that opened them. A title gives each
    // step's text and may give its own wording; its look comes from the `--header-popover-*`
    // properties, which a title sets on the component or on anything around it.
    let {
        plan,
        list,
        id,
        anchor,
        onclose,
        step: told,
        wording = UpTo,
        width = 340
    }: {
        plan: ReplayPlan
        list: ReplayListKind
        id: string
        anchor: HTMLElement | undefined
        onclose: () => void
        // `named` is set when the steps are several players', so that each says whose it is.
        step: Snippet<[step: ReplayStep, named: boolean]>
        wording?: ReplayListWording
        width?: number
    } = $props()

    const session = getGameSession()
    const words = $derived(wording[list])
    const named = $derived(spanSeveralPlayers(plan.steps.map((step) => step.action)))

    // A manual popover, because a list opened by holding its button must outlast the release.
    function openWhileMounted(panel: HTMLDivElement) {
        if (anchor) {
            const place = popoverBelowEnd(anchor, width)
            panel.style.top = `${place.top}px`
            panel.style.right = `${place.right}px`
        }
        panel.showPopover()
        return closeOnOutsidePressOrEscape(panel, anchor, onclose)
    }

    function replay(index: number) {
        onclose()
        void session.replayThrough(index)
    }
</script>

<div
    {id}
    class="replay-list"
    popover="manual"
    role="dialog"
    aria-label={words.heading}
    style:width="min({width}px, 100vw - 16px)"
    {@attach openWhileMounted}
>
    <p class="heading">{words.heading}</p>
    <ol>
        {#each plan.steps as step, index (step.id)}
            <li class:waiting={step.status !== 'runnable'}>
                {#if step.status === 'runnable'}
                    <button
                        type="button"
                        class="step"
                        disabled={session.busy}
                        onclick={() => replay(index)}
                    >
                        <span class="number">{index + 1}</span>
                        <span class="told">{@render told(step, named)}</span>
                    </button>
                {:else}
                    <div class="step">
                        <span class="number">{index + 1}</span>
                        <span class="told">
                            {@render told(step, named)}
                            <span class="status"
                                >{step.status === 'blocked' ? 'Not possible now' : 'Later'}</span
                            >
                        </span>
                    </div>
                {/if}
                <button
                    type="button"
                    class="dismiss"
                    aria-label="{words.dismiss}: step {index + 1}"
                    title={words.dismiss}
                    disabled={session.busy}
                    onclick={() => session.dismissReplayAction(step.id)}>×</button
                >
            </li>
        {/each}
    </ol>
    {#if list === 'replay'}
        <div class="footer">
            <button
                type="button"
                class="clear"
                disabled={session.busy}
                onclick={() => session.clearReplay()}>Clear the list</button
            >
        </div>
    {/if}
</div>

<style>
    .replay-list {
        position: fixed;
        inset: auto;
        margin: 0;
        max-height: min(70dvh, 440px);
        overflow-y: auto;
        padding: 8px;
        border: var(--header-popover-border, 1px solid #b8a995);
        border-radius: var(--header-popover-radius, 8px);
        background: var(--header-popover-surface, #fffaf3);
        color: var(--header-popover-text, #3d2f24);
        box-shadow: var(--header-popover-shadow, none);
        font-family: var(--header-popover-font, inherit);
        font-size: var(--header-popover-size, 13px);
    }
    .heading {
        margin: 0;
        padding: 0 4px 4px;
        color: var(--header-popover-accent, inherit);
        font-family: var(--header-popover-heading-font, inherit);
        font-size: var(--header-popover-heading-size, inherit);
        font-weight: var(--header-popover-heading-weight, 650);
        letter-spacing: var(--header-popover-heading-spacing, normal);
        text-transform: var(--header-popover-heading-transform, none);
    }
    ol {
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 4px;
        border-top: 1px solid var(--header-popover-rule, #d8cbb8);
    }
    .step {
        display: flex;
        flex: 1 1 auto;
        min-width: 0;
        align-items: baseline;
        gap: 8px;
        padding: 7px 4px;
        border: 0;
        border-radius: 5px;
        background: none;
        color: inherit;
        font: inherit;
        line-height: 1.35;
        text-align: left;
    }
    button {
        cursor: pointer;
    }
    button:hover:enabled {
        background: var(--header-popover-hover, #efe7db);
    }
    .waiting .step {
        color: var(--header-popover-dim, #7d6a58);
    }
    .number {
        flex: none;
        min-width: 1.1em;
        color: var(--header-popover-accent, inherit);
        font-family: var(--header-popover-heading-font, inherit);
    }
    .told {
        min-width: 0;
    }
    .status {
        display: block;
        font-size: 0.88em;
        color: var(--header-popover-dim, #7d6a58);
    }
    .dismiss {
        flex: none;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 5px;
        background: none;
        color: var(--header-popover-dim, #7d6a58);
        font-size: 19px;
        line-height: 1;
    }
    .footer {
        display: flex;
        justify-content: flex-end;
        padding-top: 8px;
        border-top: 1px solid var(--header-popover-rule, #d8cbb8);
    }
    .clear {
        padding: var(--header-popover-button-padding, 5px 10px);
        border: var(--header-popover-button-border, 0);
        border-radius: var(--header-popover-button-radius, 5px);
        background: var(--header-popover-button-surface, transparent);
        color: var(--header-popover-button-text, inherit);
        font-family: inherit;
        font-size: var(--header-popover-button-size, inherit);
        font-weight: var(--header-popover-button-weight, 600);
        letter-spacing: var(--header-popover-button-spacing, normal);
        text-transform: var(--header-popover-button-transform, none);
    }
    button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    @media (pointer: coarse) {
        .dismiss {
            width: 42px;
            height: 42px;
        }
        .clear {
            min-height: 36px;
        }
    }
</style>
