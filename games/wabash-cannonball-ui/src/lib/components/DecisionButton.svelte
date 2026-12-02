<script lang="ts">
    import type { DecisionView } from '$lib/model/session.svelte.js'
    import { decisionStep } from '$lib/utils/decisions.js'

    // A plain solid button: the Decision's name and its place on its track ("1 of 3").
    let {
        view,
        disabled,
        onchoose
    }: { view: DecisionView; disabled: boolean; onchoose: () => void } = $props()
</script>

{#if view.available}
    <button type="button" class="decision" {disabled} onclick={onchoose}>
        <span class="name">{view.decision}</span>
        <small>{decisionStep(view)}</small>
    </button>
{:else}
    <div class="decision off">
        <span class="name">{view.decision}</span>
        <small>{decisionStep(view)}</small>
    </div>
{/if}

<style>
    .decision {
        display: inline-flex;
        gap: 8px;
        align-items: baseline;
        min-height: 38px;
        padding: 6px 14px;
        border: 1.5px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        color: var(--wc-ink);
    }

    button.decision:disabled {
        border-color: var(--wc-line);
        color: var(--wc-disabled);
        cursor: default;
    }

    .decision.off {
        border-color: var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
    }

    .name {
        font-size: 15px;
        font-weight: 700;
    }

    small {
        color: var(--wc-ink-soft);
        font-size: 12.5px;
    }

    .off small,
    button:disabled small {
        color: var(--wc-disabled);
    }

    /* Phones: three side by side, the name over its place. */
    @media (max-width: 639px) {
        .decision {
            flex-direction: column;
            gap: 0;
            align-items: center;
            justify-content: center;
            min-width: 0;
            padding: 5px 2px;
        }

        .name {
            max-width: 100%;
            overflow: hidden;
            font-size: 12.5px;
            text-overflow: ellipsis;
        }

        small {
            font-size: 11.5px;
        }
    }
</style>
