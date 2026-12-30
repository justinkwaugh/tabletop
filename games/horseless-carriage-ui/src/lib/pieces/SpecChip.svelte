<script lang="ts">
    import { DIMENSION_NAMES, type Dimension } from '@tabletop/horseless-carriage'

    let {
        dimension,
        value,
        size = 20,
        off = false
    }: { dimension: Dimension; value: number | string; size?: number; off?: boolean } = $props()
</script>

<span
    class="chip"
    class:off
    style:--chip="var(--hc-{dimension})"
    style:--size="{size}px"
    title="{DIMENSION_NAMES[dimension]} {value}">{value}</span
>

<style>
    .chip {
        display: inline-grid;
        flex: none;
        place-items: center;
        min-width: var(--size);
        height: var(--size);
        padding-inline: 1px;
        border-radius: 2px;
        font-family: var(--hc-display);
        font-size: calc(var(--size) * 0.6);
        line-height: 1;
        color: #fff;
        background: var(--chip);
    }

    .off {
        color: var(--chip);
        background: var(--hc-cream);
        box-shadow: inset 0 0 0 2px var(--chip);
    }
</style>
