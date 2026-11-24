<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { railroadId }: { railroadId: RailroadId } = $props()

    const style = $derived(RAILROAD_STYLE[railroadId])
</script>

<span class="badge" style:background={style.fill} style:color={style.text}
    >{railroadDefinition(railroadId).shortName}</span
>

<style>
    .badge {
        display: inline-block;
        border-radius: 4px;
        padding: 1px 6px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        line-height: 1.4;
        white-space: nowrap;
    }
</style>
