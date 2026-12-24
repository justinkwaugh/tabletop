<script lang="ts">
    import type { Snippet } from 'svelte'

    let {
        children,
        label,
        dull = false,
        disabled = false,
        onpress
    }: {
        children: Snippet
        label: string
        dull?: boolean
        disabled?: boolean
        onpress: () => void
    } = $props()
</script>

<button type="button" class:dull aria-label={label} {disabled} onclick={onpress}
    >{@render children()}</button
>

<style>
    button {
        position: relative;
        z-index: 2;
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 4px;
        margin-right: -2px;
        padding: 4px 8px;
        border-radius: 3px;
        background: var(--pp-camel);
        color: var(--pp-camel-ink);
        font-weight: 700;
        cursor: pointer;
    }
    button::after {
        content: '';
        position: absolute;
        inset: -5px;
    }
    @media (pointer: coarse) {
        button::after {
            inset: -8px -5px;
        }
    }
    .dull {
        background: var(--pp-paper-edge);
        color: var(--pp-ink);
    }
    button:disabled {
        cursor: default;
    }
</style>
