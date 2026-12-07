<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The press that ends the turn. While a press saves it reads Saving… with a spinner, at the
    // width of the wider of its two labels, so nothing around it moves. An `amount` follows the
    // label in banknote type; `light` is the pale confirm for a turn that sends nothing.
    let {
        label,
        amount,
        light = false,
        onclick
    }: { label: string; amount?: string; light?: boolean; onclick: () => void } = $props()

    const gameSession = getGameSession()
    const saving = $derived(gameSession.busy)
</script>

<button type="button" class="primary confirm" class:light class:saving disabled={saving} {onclick}>
    <span class="label" class:ghost={saving}
        >{label}{#if amount}
            <span class="px">{amount}</span>{/if}</span
    >
    <span class="label" class:ghost={!saving}><span class="spin"></span>Saving…</span>
</button>

<style>
    .confirm {
        display: inline-grid;
    }

    .label {
        display: inline-flex;
        grid-area: 1 / 1;
        align-items: center;
        justify-content: center;
        gap: 8px;
    }

    .ghost {
        visibility: hidden;
    }

    .saving {
        cursor: progress;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    .light {
        background: #f7f9fb;
        color: #232d36;
    }

    @media (hover: hover) {
        .light:hover:not(:disabled) {
            background: #e2e8ec;
        }
    }

    .light .spin {
        border-color: rgba(35, 45, 54, 0.25);
        border-top-color: #232d36;
    }

    .spin {
        width: 14px;
        height: 14px;
        border: 2px solid rgba(233, 238, 242, 0.3);
        border-top-color: #e9eef2;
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
</style>
