<script lang="ts">
    import type { Point } from '@tabletop/common'
    import type { RailroadId } from '@tabletop/wabash-cannonball'
    import { CUBE_RX, type CubeBox } from '$lib/utils/hexLayout.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    let { center, box, railroadId }: { center: Point; box: CubeBox; railroadId: RailroadId } =
        $props()
</script>

<rect
    x={center.x + box.x}
    y={center.y + box.y}
    width={box.size}
    height={box.size}
    rx={CUBE_RX}
    fill={RAILROAD_STYLE[railroadId].fill}
    stroke="var(--wc-ink)"
    stroke-width={box.edge}
></rect>
