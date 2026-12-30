<script lang="ts">
    import type { SpaceId } from '@tabletop/feudum'
    import { cubicOut } from 'svelte/easing'
    import { RoundRing, SpaceCentres } from '$lib/utils/boardGeometry.js'

    let {
        spaces,
        colour,
        reducedMotion
    }: { spaces: readonly SpaceId[]; colour: string; reducedMotion: boolean } = $props()

    const RingMs = 200

    const grow = (_ring: Element) => ({
        duration: reducedMotion ? 0 : RingMs,
        easing: cubicOut,
        css: (t: number) => `transform: scale(${t});`
    })
</script>

{#each spaces as spaceId (spaceId)}
    {@const { x, y } = SpaceCentres[spaceId]}
    <g transform="translate({x} {y})" aria-hidden="true" data-space-ring={spaceId}>
        <g transition:grow>
            <circle
                r={RoundRing.radius}
                fill="none"
                stroke="var(--feudum-halo)"
                stroke-width={RoundRing.dark}
                stroke-opacity="0.7"
            ></circle>
            <circle r={RoundRing.radius} fill="none" stroke={colour} stroke-width={RoundRing.width}
            ></circle>
        </g>
    </g>
{/each}
