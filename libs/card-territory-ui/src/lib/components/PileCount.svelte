<script lang="ts">
    // How many cards a pile holds, on its corner.
    let { count }: { count: number } = $props()
</script>

<span class="chip" aria-hidden="true">{count}</span>

<style>
    .chip {
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        min-width: 20px;
        height: 20px;
        /* Digits sit above the middle of their line, over room left for descenders. */
        padding: 1px 5px 0;
        border-radius: 10px;
        background: var(--ct-panel);
        box-shadow: inset 0 0 0 1px var(--ct-panel-edge);
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        color: var(--ct-ink);
    }
</style>
