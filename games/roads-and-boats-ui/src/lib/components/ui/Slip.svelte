<script lang="ts">
    import type { Snippet } from 'svelte'

    // Stacked, the actions stand in a line of their own under the words.
    let {
        children,
        actions,
        stacked = false
    }: { children: Snippet; actions?: Snippet; stacked?: boolean } = $props()
</script>

<div class="slip" class:stacked role="group">
    <div class="words">{@render children()}</div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
    .slip {
        display: flex;
        align-items: stretch;
        min-height: 48px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        overflow: hidden;
        font-size: 15.5px;
        font-weight: 700;
        line-height: 1.15;
        color: var(--rb-ink);
        background: var(--rb-paper);
        pointer-events: auto;
    }

    .words {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 6px;
        min-width: 0;
        padding: 5px 9px;
    }

    .actions {
        display: flex;
        flex: none;
    }

    .actions > :global(button) {
        min-width: 46px;
        min-height: 44px;
        padding: 0 11px;
        border-width: 0 0 0 2px;
        border-radius: 0;
        font-size: 15.5px;
        translate: none;
    }

    .stacked {
        flex-direction: column;
    }

    .stacked .actions > :global(button) {
        flex: 1;
        border-top-width: 2px;
    }

    .stacked .actions > :global(button:first-child) {
        border-left-width: 0;
    }
</style>
