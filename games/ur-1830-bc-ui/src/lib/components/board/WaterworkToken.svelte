<script lang="ts">
    import { WaterworkKind } from '@tabletop/ur-1830-bc'

    // A state's waterwork, centred on (x, y) in a 36-unit box at scale 1, in the state's colour
    // with its figure in the state's ink. A reservoir is a square basin with a wave under the
    // figure; a pump is a disc with a turning arrow round it.
    let {
        x,
        y,
        kind,
        fill,
        ink,
        figure,
        scale = 1,
        title
    }: {
        x: number
        y: number
        kind: WaterworkKind
        fill: string
        ink: string
        figure?: string | number
        scale?: number
        title?: string
    } = $props()

    const DARK = '#2b2420'
</script>

<g transform="translate({x} {y}) scale({scale})">
    {#if title}<title>{title}</title>{/if}
    {#if kind === WaterworkKind.Reservoir}
        <rect x="-18" y="-18" width="36" height="36" rx="3" {fill} stroke={DARK} stroke-width="1.6"
        ></rect>
        <path
            d={figure === undefined
                ? 'M-13,2 q3.25,-3 6.5,0 t6.5,0 t6.5,0 t6.5,0'
                : 'M-13,11.5 q3.25,-3 6.5,0 t6.5,0 t6.5,0 t6.5,0'}
            fill="none"
            stroke={ink}
            stroke-width={figure === undefined ? 3 : 1.6}
            stroke-linecap="round"
            opacity="0.85"
        ></path>
        {#if figure !== undefined}
            <text y="5" text-anchor="middle" class="figure" fill={ink}>{figure}</text>
        {/if}
    {:else}
        <circle r="18" {fill} stroke={DARK} stroke-width="1.6"></circle>
        <g opacity="0.85">
            <path
                d="M-9.9,-9.1 A13.5,13.5 0 1 0 1.5,-13.4"
                fill="none"
                stroke={ink}
                stroke-width={figure === undefined ? 3 : 1.6}
                stroke-linecap="round"
            ></path>
            <path
                d="M0.6,-16.8 L5.6,-13.2 L0.4,-9.8 Z"
                fill={ink}
                transform={figure === undefined ? 'scale(1.3)' : undefined}
            ></path>
        </g>
        {#if figure !== undefined}
            <text y="7" text-anchor="middle" class="figure" fill={ink}>{figure}</text>
        {/if}
    {/if}
</g>

<style>
    .figure {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 21px;
        pointer-events: none;
    }
</style>
