<script lang="ts">
    import type { MapAnimator } from '$lib/animators/mapAnimator.svelte.js'
    import type { MapLayout } from '$lib/utils/mapGeometry.js'
    import UnitGroup from './UnitGroup.svelte'

    let { animator, layout }: { animator: MapAnimator; layout: MapLayout } = $props()
</script>

<g class="flights" aria-hidden="true">
    {#each animator.flights as flight (flight.id)}
        <g {@attach animator.flight(flight.id)}>
            <UnitGroup
                at={flight.at}
                shape={flight.shape}
                tones={flight.tones}
                count={flight.count}
                scale={layout.piece}
                lie={flight.lie}
                label=""
            />
        </g>
    {/each}
</g>

<style>
    .flights {
        pointer-events: none;
    }
</style>
