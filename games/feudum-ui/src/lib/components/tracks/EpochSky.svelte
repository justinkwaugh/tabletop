<script lang="ts">
    import { EpochTrack, type HydratedFeudumGameState } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import PieceVeil from '$lib/components/map/PieceVeil.svelte'
    import { PlainChrome, dimmedWithRest, type BoardChrome } from '$lib/model/boardChrome.js'
    import { EpochRays, trackPlace } from '$lib/utils/boardGeometry.js'
    import { SunRays } from '$lib/utils/trackShape.js'
    import { circleD, rectD } from '$lib/utils/veilShapes.js'

    /** R-4.12 */
    let {
        state,
        chrome = PlainChrome
    }: {
        state: HydratedFeudumGameState
        chrome?: BoardChrome
    } = $props()

    const SunRay = rectD({ x: -1.5, y: -17, width: 3, height: 5 })
    let dim = $derived(dimmedWithRest(chrome))
    let ray = $derived(EpochTrack.find(({ id }) => id === state.epoch))
</script>

{#if ray}
    <BoardPiece at={trackPlace(EpochRays, ray.id)} piece="epoch-marker">
        <g data-epoch-marker={ray.ray} role="img" aria-label="epoch marker on {ray.ray}">
            <title>Epoch {ray.ray}</title>
            {#each SunRays as angle (angle)}
                <line
                    x1="0"
                    y1="-17"
                    x2="0"
                    y2="-12"
                    transform="rotate({angle})"
                    stroke="var(--feudum-wood-dark)"
                    stroke-width="3"
                ></line>
                {#if dim}
                    <PieceVeil shape={SunRay} transform="rotate({angle})" />
                {/if}
            {/each}
            <circle
                r="12"
                fill="var(--feudum-wood-piece)"
                stroke="var(--feudum-wood-dark)"
                stroke-width="2"
            ></circle>
            {#if dim}
                <PieceVeil shape={circleD(0, 0, 13)} />
            {/if}
        </g>
    </BoardPiece>
{/if}
