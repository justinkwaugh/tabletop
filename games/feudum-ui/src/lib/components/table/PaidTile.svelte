<script lang="ts">
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import type { TilePays } from '$lib/model/tileCover.js'
    import type { TileArt } from '$lib/model/tileName.js'

    /** R-4.4-H1, R-4.10.1 */
    let { art, pays, size }: { art: TileArt; pays?: TilePays; size: number } = $props()

    const GoodShare = 0.68
</script>

<span class="tile" class:paid={pays?.brings}>
    <TileFace
        faceShown={true}
        epoch={art.epoch}
        landscape={art.landscape}
        region={art.region}
        {size}
    />
    {#if pays?.brings && !pays.eaten}
        <span class="good" data-tile-good={pays.brings}>
            <GoodToken good={pays.brings} size={size * GoodShare} />
        </span>
    {/if}
</span>

<style>
    .tile {
        position: relative;
        display: flex;
    }

    .paid::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 3px;
        background: var(--feudum-dim);
    }

    .good {
        position: absolute;
        z-index: 1;
        inset: 0;
        display: grid;
        place-items: center;
    }
</style>
