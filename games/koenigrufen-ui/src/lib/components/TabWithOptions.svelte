<script lang="ts">
    import type { Snippet } from 'svelte'
    import CardStyleToggle from './CardStyleToggle.svelte'

    // A side tab with the viewer's options at its foot, in the same place on every tab; the tab's
    // content scrolls above them.
    let { children }: { children: Snippet } = $props()
</script>

<div class="tab">
    <div class="body">{@render children()}</div>
    <CardStyleToggle />
</div>

<style>
    .tab {
        display: flex;
        flex-direction: column;
        gap: 8px;
        height: 100%;
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow: auto;
    }
</style>
