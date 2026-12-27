<script lang="ts">
    import type { Good } from '@tabletop/antiquity'
    import { GOOD_ART, GOOD_COLORS } from '$lib/images/art.js'
    import { GOOD_NAMES } from '$lib/words/goodWords.js'

    let {
        good,
        size = 26,
        faint = false
    }: { good: Good; size?: number; faint?: boolean } = $props()
</script>

<span
    class="good"
    class:faint
    style:--color={GOOD_COLORS[good]}
    style:--size="{size}px"
    role="img"
    aria-label={GOOD_NAMES[good]}
    title={GOOD_NAMES[good]}><img src={GOOD_ART[good]} alt="" draggable="false" /></span
>

<style>
    .good {
        display: inline-block;
        flex: none;
        width: var(--size);
        height: var(--size);
        padding: calc(var(--size) * 0.03);
        border: max(1px, calc(var(--size) * 0.045)) solid var(--aq-ink);
        border-radius: calc(var(--size) * 0.13);
        vertical-align: middle;
        background: var(--color);
    }

    .faint {
        opacity: 0.32;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
