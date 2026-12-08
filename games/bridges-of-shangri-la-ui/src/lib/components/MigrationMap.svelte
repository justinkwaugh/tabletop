<script lang="ts">
    import { range } from '@tabletop/common'
    import { BOARD_SIZE, villageCenter, VILLAGES } from '$lib/board/geometry.js'

    let { from, to, color, size }: { from: number; to: number; color: string; size: number } =
        $props()

    const DOT_RADIUS = 62
    const END_RADIUS = 96
    const HEAD_LENGTH = 190
    const MARGIN = 64
    const VIEW = BOARD_SIZE - MARGIN * 2

    const arrow = $derived.by(() => {
        const start = villageCenter(from)
        const end = villageCenter(to)
        const length = Math.hypot(end.x - start.x, end.y - start.y)
        const heading = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI
        const reach = length - END_RADIUS * 0.4
        return {
            transform: `translate(${start.x} ${start.y}) rotate(${heading})`,
            shaft: `M0-34H${reach - HEAD_LENGTH}V-120L${reach} 0 ${reach - HEAD_LENGTH} 120V34H0z`
        }
    })
</script>

<svg
    width={size}
    height={size}
    viewBox="{MARGIN} {MARGIN} {VIEW} {VIEW}"
    role="img"
    aria-label="From village {from + 1} to village {to + 1}"
>
    <rect x={MARGIN} y={MARGIN} width={VIEW} height={VIEW} rx="130" class="sea"></rect>
    {#each range(0, VILLAGES) as village (village)}
        {@const center = villageCenter(village)}
        <circle
            class="village"
            class:end={village === from || village === to}
            cx={center.x}
            cy={center.y}
            r={village === from || village === to ? END_RADIUS : DOT_RADIUS}
        ></circle>
    {/each}
    <path class="arrow" transform={arrow.transform} d={arrow.shaft} fill={color}></path>
</svg>

<style>
    svg {
        display: block;
        flex: none;
    }

    .sea {
        fill: #35477c;
    }

    .village {
        fill: #8d9cc4;
    }

    .village.end {
        fill: #fde3b4;
    }

    .arrow {
        stroke: #1b1712;
        stroke-width: 32;
        stroke-linejoin: round;
    }
</style>
