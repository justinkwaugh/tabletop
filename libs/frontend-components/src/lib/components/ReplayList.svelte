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
    import HeaderStepList from './HeaderStepList.svelte'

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

    function replay(index: number) {
        onclose()
        void session.replayThrough(index)
    }
</script>

<HeaderStepList
    {id}
    {anchor}
    {onclose}
    heading={words.heading}
    {width}
    steps={plan.steps}
    key={(step) => step.id}
    disabled={session.busy}
    pressable={(step) => step.status === 'runnable'}
    onpress={replay}
    footer={list === 'replay' ? clear : undefined}
>
    {#snippet row(step)}
        {@render told(step, named)}
        {#if step.status !== 'runnable'}
            <span class="status">{step.status === 'blocked' ? 'Not possible now' : 'Later'}</span>
        {/if}
    {/snippet}
    {#snippet aside(step, index)}
        <button
            type="button"
            class="dismiss"
            aria-label="{words.dismiss}: step {index + 1}"
            title={words.dismiss}
            disabled={session.busy}
            onclick={() => session.dismissReplayAction(step.id)}>×</button
        >
    {/snippet}
</HeaderStepList>

{#snippet clear()}
    <button
        type="button"
        class="clear"
        disabled={session.busy}
        onclick={() => session.clearReplay()}>Clear the list</button
    >
{/snippet}

<style>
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
