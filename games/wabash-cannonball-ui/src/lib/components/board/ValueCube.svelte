<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { centredBaseline } from '$lib/utils/boardGeometry.js'
    import { VALUE_CUBE, type ValueCube } from '$lib/utils/hexLayout.js'
    import { ValueMark } from '$lib/utils/mapLabels.js'

    // A cube of a hex's value row: white with the value now; the development mark, a hollow
    // square with a dashed purple outline and a purple figure, for what development gives; and
    // the development cube, filled purple with a white figure, on a developed hex.
    let { center, cube }: { center: Point; cube: ValueCube } = $props()

    type Look = { fill: string; edge: string; dashes?: string; figure: string }

    const LOOKS: Record<ValueCube['mark'], Look> = {
        [ValueMark.Current]: {
            fill: 'var(--wc-panel)',
            edge: 'var(--wc-value-edge)',
            figure: 'var(--wc-ink)'
        },
        [ValueMark.Development]: {
            fill: 'var(--wc-panel)',
            edge: 'var(--wc-development)',
            dashes: VALUE_CUBE.dashes,
            figure: 'var(--wc-development)'
        },
        [ValueMark.Developed]: {
            fill: 'var(--wc-development)',
            edge: 'var(--wc-development)',
            figure: 'var(--wc-on-development)'
        }
    }

    const look = $derived(LOOKS[cube.mark])
</script>

<rect
    x={center.x + cube.x}
    y={center.y + cube.y}
    width={cube.width}
    height={cube.height}
    rx={VALUE_CUBE.rx}
    fill={look.fill}
    stroke={look.edge}
    stroke-width={VALUE_CUBE.edge}
    stroke-dasharray={look.dashes}
    data-mark={cube.mark}
></rect>
{#if cube.value !== undefined}
    <text
        x={center.x + cube.x + cube.width / 2}
        y={centredBaseline(center.y + cube.y + cube.height / 2, VALUE_CUBE.digitSize)}
        font-size={VALUE_CUBE.digitSize}
        font-weight="700"
        text-anchor="middle"
        fill={look.figure}>{cube.value}</text
    >
{/if}
