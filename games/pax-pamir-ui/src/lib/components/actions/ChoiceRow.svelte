<script lang="ts">
    import type { Snippet } from 'svelte'

    let { label, children }: { label?: string; children: Snippet } = $props()
</script>

<div class="row" role="group" aria-label={label}>
    {#if label}<span class="label">{label}</span>{/if}
    {@render children()}
</div>

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 6px;
        max-width: 100%;
    }
    .label {
        margin-right: 2px;
        font-size: 14px;
        color: var(--pp-dim);
    }
</style>
