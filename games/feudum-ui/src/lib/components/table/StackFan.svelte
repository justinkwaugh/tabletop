<script lang="ts">
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import { FanPad, fanTilesOf, type FanPlace } from '$lib/model/spacePlace.js'
    import type { StackFace } from '$lib/model/tableLayers.svelte.js'

    /** docs/hidden-information.md: it is given epochs alone, so no tile's other side is in it. */
    let { face, at }: { face: StackFace; at: FanPlace } = $props()

    let tiles = $derived(fanTilesOf(face.epochs, at.tile))
</script>

<div class="fan" class:under={at.point.under} aria-hidden="true" data-fan-of={face.region}>
    {#each tiles as { epoch, x }, index (index)}
        <span
            class="tile"
            style:left="{FanPad + x}px"
            style:top="{FanPad}px"
            style:z-index={tiles.length - index}
            data-fan-tile={epoch}
        >
            <TileFace faceShown={false} {epoch} region={face.region} size={at.tile} />
        </span>
    {/each}
    <span class="point" style:left="{at.point.x}px"></span>
</div>

<style>
    .fan {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: var(--feudum-surface-raised);
        outline: 2px solid var(--feudum-gilt);
    }

    .tile {
        position: absolute;
        border-radius: 5%;
        box-shadow: 1px 2px 0 1px color-mix(in srgb, var(--feudum-halo) 60%, transparent);
    }

    .point {
        position: absolute;
        bottom: 100%;
        width: 0;
        border: 9px solid transparent;
        border-top-width: 0;
        border-bottom-color: var(--feudum-gilt);
        transform: translateX(-50%);
    }

    .under .point {
        top: 100%;
        bottom: auto;
        border-width: 9px 9px 0;
        border-color: var(--feudum-gilt) transparent transparent;
    }
</style>
