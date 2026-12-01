<script lang="ts">
    import type { DecisionView } from '$lib/model/session.svelte.js'
    import { decisionStep } from '$lib/utils/decisions.js'

    let {
        view,
        disabled,
        onchoose
    }: { view: DecisionView; disabled: boolean; onchoose: () => void } = $props()

    const steps = $derived(Array.from({ length: view.end + 1 }, (_, index) => index))
</script>

{#snippet track()}
    <span class="pips" aria-hidden="true">
        {#each steps as step (step)}
            <span class="pip" class:on={step === view.marker} class:end={step === view.end}></span>
        {/each}
    </span>
{/snippet}

{#if view.available}
    <button type="button" class="decision" {disabled} onclick={onchoose}>
        <span class="name">{view.decision}</span>
        {@render track()}
        <small>{decisionStep(view)}</small>
    </button>
{:else}
    <div class="decision off">
        <span class="name">{view.decision}</span>
        {@render track()}
        <small>{decisionStep(view)}</small>
    </div>
{/if}

<style>
    .decision {
        display: flex;
        flex-direction: column;
        gap: 4px;
        align-items: flex-start;
        min-width: 150px;
        min-height: 34px;
        padding: 7px 12px;
        border: 2px dashed var(--wc-gold);
        border-radius: 8px;
        background: var(--wc-gold-fill);
        color: var(--wc-ink);
        text-align: left;
    }

    button.decision:hover:enabled {
        border-style: solid;
    }

    button.decision:disabled {
        color: var(--wc-disabled);
        cursor: default;
    }

    .decision.off {
        border: 1.5px solid var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
    }

    .name {
        font-size: 15px;
        font-weight: 700;
    }

    small {
        color: var(--wc-ink-soft);
        font-size: 12px;
    }

    .off small {
        color: var(--wc-disabled);
    }

    .pips {
        display: inline-flex;
        gap: 3px;
    }

    .pip {
        width: 16px;
        height: 12px;
        border: 1.3px solid var(--wc-hex-figure);
        border-radius: 2px;
        background: var(--wc-panel);
    }

    .pip.end {
        border-width: 2px;
        border-color: var(--wc-ink-soft);
    }

    .pip.on {
        border-color: var(--wc-ink);
        background: var(--wc-tan);
    }

    @media (max-width: 639px) {
        .decision {
            width: 100%;
        }
    }
</style>
