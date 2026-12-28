<script lang="ts">
    import type { Snippet } from 'svelte'

    // Where the work on a tile is done, below what lies there.
    let { options, children }: { options?: Snippet; children: Snippet } = $props()
</script>

<div class="bench">
    <div class="options">{@render options?.()}</div>
    {@render children()}
</div>

<style>
    .bench {
        display: flex;
        flex: none;
        flex-direction: column;
        gap: 6px;
        padding: 8px 9px;
        border-top: 2.5px solid var(--rb-ink);
        background: var(--rb-board-low);
    }

    .options {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .bench .options > :global(*) {
        margin-block: 0;
    }

    .options:not(:has(*)) {
        display: none;
    }

    :global(.rb-plot) .bench {
        gap: 7px;
        padding: 9px 12px 10px;
    }
</style>
