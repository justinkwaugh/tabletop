<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The press that ends the turn. While a press saves it reads Saving… with a spinner, at the
    // width of the wider of its two labels, so nothing around it moves. `label` is its name; its
    // children, when given, draw it (a tile in place of a locomotive's name). `light` is the pale
    // confirm for a turn that sends nothing.
    let {
        label,
        light = false,
        onclick,
        children
    }: { label: string; light?: boolean; onclick: () => void; children?: Snippet } = $props()

    const gameSession = getGameSession()
    const saving = $derived(gameSession.busy)
</script>

<button
    type="button"
    class="confirm"
    class:light
    class:saving
    disabled={saving}
    aria-label={children && !saving ? label : undefined}
    {onclick}
>
    <span class="label" class:ghost={saving}
        >{#if children}{@render children()}{:else}{label}{/if}</span
    >
    <span class="label" class:ghost={!saving} aria-hidden={!saving}
        ><span class="spin"></span>Saving…</span
    >
</button>

<style>
    .confirm {
        display: inline-grid;
        align-items: center;
        height: 36px;
        border-radius: 5px;
        padding: 0 14px;
        background: var(--lw-brass);
        box-shadow:
            inset 0 1px 0 var(--lw-brass-light),
            inset 0 -2px 0 var(--lw-gold-deep),
            0 2px 4px #00000066;
        color: var(--lw-on-brass);
        font-family: var(--lw-words);
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }

    .confirm:active:not(:disabled) {
        transform: translateY(1px);
    }

    .label {
        display: inline-flex;
        grid-area: 1 / 1;
        align-items: center;
        justify-content: center;
        gap: 6px;
    }

    /* A brass plate on the desk, its words stamped into it. */
    .label {
        text-shadow: 0 1px 0 var(--lw-brass-shadow);
    }

    .label :global(b) {
        font-family: var(--lw-figures);
        font-size: 18px;
    }

    .ghost {
        visibility: hidden;
    }

    .saving {
        cursor: progress;
    }

    /* A confirm that sends nothing: an outline on the desk. */
    .light {
        background: transparent;
        box-shadow: inset 0 0 0 1.5px var(--lw-desk-line);
        color: var(--lw-on-desk);
    }

    .light .label {
        text-shadow: none;
    }

    .light .spin {
        border-color: var(--lw-desk-line);
        border-top-color: var(--lw-on-desk);
    }

    .spin {
        width: 14px;
        height: 14px;
        border: 2px solid var(--lw-spin-track);
        border-top-color: var(--lw-on-brass);
        border-radius: 50%;
    }

    /* The spinner turns only while a press saves. */
    .saving .spin {
        animation: spin 0.8s linear infinite;
    }

    @media (prefers-reduced-motion: reduce) {
        .saving .spin {
            animation: none;
        }
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    @container lw-table (width < 860px) {
        .confirm {
            height: 40px;
        }
    }

    @container lw-table (width < 520px) {
        .confirm {
            height: 44px;
        }
    }
</style>
