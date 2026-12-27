<script lang="ts">
    import type { Snippet } from 'svelte'

    let { children, actions }: { children: Snippet; actions?: Snippet } = $props()
</script>

<div class="slip" role="group">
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
</style>
