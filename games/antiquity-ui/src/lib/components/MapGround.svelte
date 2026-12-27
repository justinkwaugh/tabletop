<script lang="ts">
    import { Terrain, type HexId, type Land, type PlacedTile } from '@tabletop/antiquity'
    import { TILE_ART, skullArt } from '$lib/images/art.js'
    import { SIDE, hexCenter, hexesPath, tileBox } from '$lib/map/mapShape.js'

    let {
        tiles,
        land,
        style
    }: { tiles: readonly PlacedTile[]; land: Land; style: 'painted' | 'plain' } = $props()

    const hexes = $derived([...land.map.hexes.values()])
    const all = $derived(hexesPath(land.map.hexes.keys()))
    const cut = $derived(hexesPath(land.cleared))

    function printed(terrain: Terrain): HexId[] {
        return hexes.filter((hex) => hex.terrain === terrain).map(({ id }) => id)
    }
    const plain = $derived({
        sea: hexesPath(printed(Terrain.Sea)),
        grass: hexesPath(printed(Terrain.Grass)),
        forest: hexesPath(printed(Terrain.Forest)),
        mountain: hexesPath(printed(Terrain.Mountain))
    })
    const trees = $derived(printed(Terrain.Forest).filter((id) => !land.cleared.has(id)))
    const peaks = $derived(printed(Terrain.Mountain))
    const dead = $derived(
        [...land.polluted].filter((id) => !land.stockAt.has(id) && !land.isSettled(id))
    )
    const deadIn = $derived((terrain: Terrain) =>
        hexesPath(dead.filter((id) => land.terrain(id) === terrain))
    )
</script>

<g class="map-ground {style}">
    {#if style === 'painted'}
        {#each tiles as tile, index (index)}
            {@const { x, y, width, height, middle } = tileBox(tile)}
            <image
                href={TILE_ART[tile.tileId]}
                {x}
                {y}
                {width}
                {height}
                transform="rotate({tile.rotation * 60} {middle.x} {middle.y})"
            ></image>
        {/each}
    {:else}
        <path class="sea" d={plain.sea}></path>
        <path class="grass" d={plain.grass}></path>
        <path class="forest" d={plain.forest}></path>
        <path class="mountain" d={plain.mountain}></path>
        {#each trees as id (id)}
            {@const { x, y } = hexCenter(id)}
            <path
                class="tree"
                d="M{x - 13} {y + 12}l9 -20 9 20ZM{x - 1} {y + 16}l9 -20 9 20ZM{x - 5} {y -
                    2}l7 -17 7 17Z"
            ></path>
        {/each}
        {#each peaks as id (id)}
            {@const { x, y } = hexCenter(id)}
            <path class="peak" d="M{x - 22} {y + 14}l15 -28 9 16 6 -9 14 21Z"></path>
        {/each}
    {/if}
    <path class="cut" d={cut}></path>
    <path class="dead-sea" d={deadIn(Terrain.Sea)}></path>
    <path class="dead-grass" d={deadIn(Terrain.Grass)}></path>
    <path class="dead-forest" d={deadIn(Terrain.Forest)}></path>
    <path class="dead-mountain" d={deadIn(Terrain.Mountain)}></path>
    {#each dead as id (id)}
        {@const { x, y } = hexCenter(id)}
        <image
            class="skull"
            href={skullArt}
            x={x - SIDE * 0.5}
            y={y - SIDE * 0.5}
            width={SIDE}
            height={SIDE}
        ></image>
    {/each}
    <path class="grid" d={all}></path>
</g>

<style>
    .sea {
        fill: #8db3bd;
    }

    .grass,
    .cut {
        fill: #c3c878;
    }

    .forest {
        fill: #8fa364;
    }

    .mountain {
        fill: #c98f5c;
    }

    .tree {
        fill: #4d6335;
    }

    .peak {
        fill: #8a5733;
    }

    .dead-sea {
        fill: #566a72;
    }

    .dead-grass {
        fill: #6a704f;
    }

    .dead-forest {
        fill: #6f6a57;
    }

    .dead-mountain {
        fill: #7f6555;
    }

    .skull {
        opacity: 0.45;
    }

    .grid {
        fill: none;
        stroke: #2a1d12;
        stroke-width: 1.4;
        stroke-opacity: 0.55;
    }
</style>
