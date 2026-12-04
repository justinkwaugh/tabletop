<script lang="ts">
    import type { RailroadId } from '@tabletop/wabash-cannonball'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    // A railroad's short name on its own colour, as its card's band reads.
    let { railroadId }: { railroadId: RailroadId } = $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
</script>

<span class="badge" style:background={style.fill} style:color={style.text}>{style.short}</span>

<style>
    .badge {
        display: inline-block;
        padding: 0 5px;
        border-radius: 4px;
        box-shadow: inset 0 0 0 1px var(--wc-badge-edge);
        font-size: 0.85em;
        font-weight: 700;
        line-height: 1.45;
        white-space: nowrap;
    }
</style>
