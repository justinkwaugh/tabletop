<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { centredBaseline } from '$lib/utils/boardGeometry.js'
    import { VALUE_CUBE, type ValueCube } from '$lib/utils/hexLayout.js'
    import { ValueMark } from '$lib/utils/mapLabels.js'

    // A cube of a hex's value row: white with the value now, purple with what development gives.
    let { center, cube }: { center: Point; cube: ValueCube } = $props()

    const current = $derived(cube.mark === ValueMark.Current)
</script>

<rect
    x={center.x + cube.x}
    y={center.y + cube.y}
    width={cube.width}
    height={cube.height}
    rx={VALUE_CUBE.rx}
    fill={current ? 'var(--wc-panel)' : 'var(--wc-development)'}
    stroke={current ? 'var(--wc-value-edge)' : 'var(--wc-development)'}
    stroke-width={VALUE_CUBE.edge}
></rect>
{#if cube.value !== undefined}
    <text
        x={center.x + cube.x + cube.width / 2}
        y={centredBaseline(center.y + cube.y + cube.height / 2, VALUE_CUBE.digitSize)}
        font-size={VALUE_CUBE.digitSize}
        font-weight="700"
        text-anchor="middle"
        fill={current ? 'var(--wc-ink)' : 'var(--wc-on-development)'}>{cube.value}</text
    >
{/if}
