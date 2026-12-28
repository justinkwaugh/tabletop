<script lang="ts">
    import type { Land } from '@tabletop/roads-and-boats'
    import { hexArt } from '$lib/images/art.js'
    import { anatomyOf } from '$lib/map/anatomy.js'
    import { TILE_HEIGHT, TILE_WIDTH, hexPath } from '$lib/map/geometry.js'

    let { land }: { land: Land } = $props()

    // The pictures lap over their seams a little, so no background shows between them.
    const LAP = 0.7

    const tiles = $derived(land.tiles.map(({ id }) => anatomyOf(land, id)))
    const seams = $derived(land.tiles.map(({ id }) => hexPath(id)).join(''))
</script>

{#each tiles as { id, center, art } (id)}
    <image
        href={hexArt(art.name)}
        transform="translate({center.x.toFixed(1)} {center.y.toFixed(1)}) rotate({art.turn *
            60}){art.mirrored ? ' scale(-1 1)' : ''}"
        x={-TILE_WIDTH / 2 - LAP}
        y={-TILE_HEIGHT / 2 - LAP}
        width={TILE_WIDTH + LAP * 2}
        height={TILE_HEIGHT + LAP * 2}
        preserveAspectRatio="none"
    ></image>
{/each}
<path class="seams" d={seams}></path>

<style>
    .seams {
        fill: none;
        stroke: #1d1713;
        stroke-width: 4;
        stroke-opacity: 0.45;
    }
</style>
