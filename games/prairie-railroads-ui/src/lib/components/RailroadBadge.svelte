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
        border: 1px solid var(--pr-frame);
        border-radius: 3px;
        padding: 0 6px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        line-height: 1.4;
        white-space: nowrap;
    }
</style>
