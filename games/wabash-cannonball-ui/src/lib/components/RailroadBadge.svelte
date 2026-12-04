<script lang="ts">
    import type { RailroadId } from '@tabletop/wabash-cannonball'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId }: { railroadId: RailroadId } = $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
</script>

<span class="badge" style:background={style.fill} style:color={style.text}>{style.short}</span>

<style>
    .badge {
        display: inline-block;
        padding: 1px 6px;
        border: 1px solid var(--wc-ink);
        border-radius: 2px;
        font-size: 12px;
        font-weight: 800;
    }
</style>
