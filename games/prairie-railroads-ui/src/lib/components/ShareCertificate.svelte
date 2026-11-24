<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId, size = 'small' }: { railroadId: RailroadId; size?: 'small' | 'stack' } =
        $props()
</script>

<span
    class="certificate {size}"
    style:background={RAILROAD_STYLE[railroadId].fill}
    aria-hidden="true"
></span>

<style>
    .certificate {
        display: inline-block;
        box-sizing: border-box;
        border: 1px solid var(--pr-panel);
        outline: 1px solid var(--pr-ink-soft);
        vertical-align: middle;
    }

    .small {
        width: 14px;
        height: 10px;
        margin-right: 2px;
    }

    .stack {
        width: 18px;
        height: 12px;
    }
</style>
