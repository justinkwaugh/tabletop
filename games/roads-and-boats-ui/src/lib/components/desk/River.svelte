<script lang="ts">
    // The river between two banks, as tall as they are. Where it forks an arm runs to one side.
    let { arm }: { arm?: 'west' | 'east' } = $props()

    let width = $state(36)
    let height = $state(200)

    const LENGTH = 200
    const COURSE = 'M0 -4C-10 14 10 28 0 48S-8 80 2 100 -6 134 0 150 8 190 0 210'
    const LAYERS = ['edge', 'water', 'glint'] as const
    const courses = $derived.by(() => {
        const half = width / 2
        const down = `translate(${half} 0) scale(1 ${height / LENGTH})`
        if (!arm) return [down]
        const turn = arm === 'west' ? 90 : -90
        const aside = `translate(${half} ${height / 2}) rotate(${turn}) scale(1 ${half / LENGTH})`
        return [down, aside]
    })
</script>

<div class="river" bind:clientWidth={width} bind:clientHeight={height}>
    <svg {width} {height} aria-hidden="true">
        {#each LAYERS as layer (layer)}
            {#each courses as transform (transform)}<path class={layer} d={COURSE} {transform}
                ></path>{/each}
        {/each}
    </svg>
</div>

<style>
    .river {
        position: relative;
        flex: none;
        align-self: stretch;
        width: 36px;
        min-height: 100px;
        overflow: hidden;
    }

    svg {
        position: absolute;
        top: 0;
        left: 0;
        display: block;
    }

    path {
        fill: none;
        vector-effect: non-scaling-stroke;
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
