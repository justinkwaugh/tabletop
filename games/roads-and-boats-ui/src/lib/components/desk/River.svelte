<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Crossing } from '$lib/model/shores.js'
    import BridgePlanks from '../board/BridgePlanks.svelte'

    // Where the river forks, an arm of it runs to one side, `reach` pixels far and
    // `level` pixels from the top. One that rises here leaves at one end.
    let {
        arm,
        reach = 0,
        level,
        leaves,
        bridges = [],
        children
    }: {
        arm?: 'west' | 'east'
        reach?: number
        level?: number
        leaves?: 'north' | 'south'
        bridges?: readonly Crossing[]
        children?: Snippet
    } = $props()

    let width = $state(36)
    let height = $state(200)

    const LENGTH = 200
    const RISING = 0.6
    const COURSE = 'M0 -4C-10 14 10 28 0 48S-8 80 2 100 -6 134 0 150 8 190 0 210'
    const LAYERS = ['edge', 'water', 'glint'] as const
    const half = $derived(width / 2)
    const fork = $derived(level ?? height / 2)
    const long = $derived(reach + half)
    // A short stretch winds less, so that it keeps its shape.
    const swing = (length: number) => Math.min(1, length / 160)
    const courses = $derived.by(() => {
        const part = leaves ? RISING : 1
        const top = leaves === 'south' ? height * (1 - part) : 0
        const course = height * part
        const down = `translate(${half} ${top}) scale(${swing(course)} ${course / LENGTH})`
        if (!arm) return [down]
        const turn = arm === 'west' ? 90 : -90
        return [
            down,
            `translate(${half} ${fork}) rotate(${turn}) scale(${swing(long)} ${long / LENGTH})`
        ]
    })
    const spots: Record<Crossing, { x: number; y: number; angle: number }> = $derived({
        course: { x: half, y: height * 0.72, angle: 0 },
        above: { x: half, y: fork / 2, angle: 0 },
        below: { x: half, y: (fork + height) / 2, angle: 0 },
        arm: { x: half + (arm === 'west' ? -0.6 : 0.6) * long, y: fork, angle: 90 }
    })
</script>

<div class="river" bind:clientWidth={width} bind:clientHeight={height}>
    <svg {width} {height} aria-hidden="true">
        {#each LAYERS as layer (layer)}
            {#each courses as transform (transform)}<path class={layer} d={COURSE} {transform}
                ></path>{/each}
        {/each}
        {#each bridges as bridge (bridge)}
            {@const { x, y, angle } = spots[bridge]}
            <g transform="translate({x} {y}) scale(0.5)"
                ><BridgePlanks span={{ middle: { x: 0, y: 0 }, angle, length: 88 }} /></g
            >
        {/each}
    </svg>
    {@render children?.()}
</div>

<style>
    .river {
        position: relative;
        flex: none;
        align-self: stretch;
        width: 36px;
        min-height: 100px;
    }

    svg {
        position: absolute;
        top: 0;
        left: 0;
        display: block;
        overflow: visible;
        clip-path: inset(0 -1000px);
    }

    path {
        fill: none;
        vector-effect: non-scaling-stroke;
    }

    .edge,
    .water {
        stroke-linecap: round;
    }

    .edge {
        stroke: var(--rb-ink);
        stroke-width: 27;
    }

    .water {
        stroke: #3a56a8;
        stroke-width: 22;
    }

    .glint {
        stroke: #8ea6dc;
        stroke-width: 2.5;
        stroke-dasharray: 14 18;
    }
</style>
