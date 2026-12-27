<script lang="ts">
    import type { Snippet } from 'svelte'

    // One thing to choose in a row of them.
    let {
        onpress,
        chosen,
        disabled = false,
        title,
        children
    }: {
        onpress: () => void
        // Left out where a press acts at once.
        chosen?: boolean
        disabled?: boolean
        title?: string
        children: Snippet
    } = $props()
</script>

<button
    type="button"
    class="choice"
    class:chosen
    aria-pressed={chosen}
    {disabled}
    {title}
    onclick={onpress}>{@render children()}</button
>

<style>
    .choice {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 36px;
        padding: 4px 11px;
        border: 1px solid var(--pp-paper-edge);
        border-radius: 4px;
        background: var(--pp-paper);
        color: var(--pp-ink);
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1.2;
        text-align: left;
        cursor: pointer;
    }
    .choice:not(:disabled, .chosen):hover {
        background: #fff;
    }
    .chosen {
        border-color: var(--pp-camel);
        background: var(--pp-camel);
        color: var(--pp-camel-ink);
    }
    .choice:disabled {
        background: var(--pp-wool-high);
        border-color: var(--pp-edge);
        color: var(--pp-dim);
        cursor: not-allowed;
    }
</style>
