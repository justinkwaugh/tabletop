<script lang="ts">
    import { GOOD_NAMES, type Good } from '@tabletop/food-chain-magnate'
    import { GOOD_ART } from '$lib/utils/art.js'

    let { good, size = 20, count }: { good: Good; size?: number; count?: number } = $props()
</script>

<span class="good" title={GOOD_NAMES[good]}>
    <img
        src={GOOD_ART[good]}
        alt={GOOD_NAMES[good]}
        draggable="false"
        style:max-width="{size}px"
        style:max-height="{size}px"
    />
    {#if count !== undefined}<span class="count">{count}</span>{/if}
</span>

<style>
    .good {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
    }
    img {
        width: auto;
        height: auto;
        flex-shrink: 0;
    }
    .count {
        font-family: var(--fc-caps);
        font-size: 1.05em;
        font-weight: 700;
    }
</style>
