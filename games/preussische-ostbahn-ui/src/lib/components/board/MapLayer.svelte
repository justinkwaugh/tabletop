<script lang="ts">
    import { SpaceKind, Terrain, homeSpaceId, type MapSpace } from '@tabletop/preussische-ostbahn'
    import type { Point } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { HEX_SIZE, hexPoints } from '$lib/utils/boardGeometry.js'
    import { RAILROAD_STYLES, homeTint } from '$lib/utils/railroadStyle.js'
    import {
        APPROACH_HATCH_ID,
        CITY_FILL,
        GRID_LINE,
        HOME_INSET,
        IMPASSABLE,
        START_FILL,
        TERRAIN_FILLS,
        TERRAIN_MARKS,
        TINT_LINE,
        URBAN_ZONE_FILL,
        terrainMarkPath
    } from '$lib/utils/terrainStyle.js'
    import { cityNameLines, namedCityIds } from '$lib/utils/cityNames.js'

    type PlacedHex = { space: MapSpace; center: Point }

    const gameSession = getGameSession()
    const map = $derived(gameSession.map)
    const geometry = $derived(gameSession.geometry)

    const homes = $derived(
        new Map(
            gameSession.gameState.railroads.flatMap((railroad) => {
                const home = homeSpaceId(railroad)
                return home ? [[home, railroad.id] as const] : []
            })
        )
    )
    const starts = $derived(new Set(map.startCityIds))

    const tinted = (space: MapSpace) =>
        space.kind === SpaceKind.City || space.terrain !== Terrain.Plains

    const hexes: PlacedHex[] = $derived(
        map.spaces
            .filter((space) => space.id !== map.urbanZoneId)
            .flatMap((space) =>
                space.hexes.map((coords) => ({ space, center: geometry.hexCenter(coords) }))
            )
    )
    const plainHexes = $derived(hexes.filter(({ space }) => !homes.has(space.id) && !tinted(space)))
    const tintedHexes = $derived(hexes.filter(({ space }) => !homes.has(space.id) && tinted(space)))
    const homeHexes = $derived(hexes.filter(({ space }) => homes.has(space.id)))

    const urbanZone = $derived(map.urbanZoneId ? map.space(map.urbanZoneId) : undefined)
    const cities = $derived(map.spaces.filter((space) => space.city !== undefined))
    const named = $derived(namedCityIds(map, geometry.layout.cityNames))
    const edges = $derived(map.impassable.map(([a, b]) => geometry.sharedEdge(a, b)))

    function fill(space: MapSpace): string {
        if (space.kind !== SpaceKind.City) {
            return TERRAIN_FILLS[space.terrain]
        }
        return starts.has(space.id) ? START_FILL : CITY_FILL
    }

    // A named city keeps its top for the name, so its terrain is marked at the bottom.
    function markBase(space: MapSpace, center: Point): number {
        return named.has(space.id) ? center.y + 31 : center.y - HEX_SIZE + 22
    }

    function homeColor(space: MapSpace): string {
        const home = homes.get(space.id)
        return home ? RAILROAD_STYLES[home].fill : CITY_FILL
    }
</script>

<g class="map">
    {#if urbanZone}
        {#each urbanZone.hexes as coords (`${coords.q},${coords.r}`)}
            <polygon
                points={hexPoints(geometry.hexCenter(coords))}
                fill={URBAN_ZONE_FILL}
                stroke={URBAN_ZONE_FILL}
                stroke-width="1.5"
            ></polygon>
        {/each}
    {/if}
    {#each plainHexes as { space, center } (`${space.id}-${center.x}-${center.y}`)}
        <polygon points={hexPoints(center)} fill={fill(space)} stroke={GRID_LINE} stroke-width="0.8"
        ></polygon>
        {#if space.kind === SpaceKind.Approach}
            <polygon points={hexPoints(center)} fill={`url(#${APPROACH_HATCH_ID})`}></polygon>
        {/if}
    {/each}
    {#each tintedHexes as { space, center } (`${space.id}-${center.x}-${center.y}`)}
        <polygon points={hexPoints(center)} fill={fill(space)} stroke={TINT_LINE} stroke-width="1.2"
        ></polygon>
    {/each}
    {#each homeHexes as { space, center } (`${space.id}-${center.x}-${center.y}`)}
        <polygon
            points={hexPoints(center)}
            fill={homeColor(space)}
            stroke={homeColor(space)}
            stroke-width="1"
        ></polygon>
        <polygon points={hexPoints(center, HOME_INSET)} fill={homeTint(homeColor(space))}></polygon>
    {/each}
    {#each [...tintedHexes, ...homeHexes] as { space, center } (`mark-${space.id}-${center.x}-${center.y}`)}
        {@const mark =
            space.kind === SpaceKind.City
                ? terrainMarkPath(space.terrain, center.x, markBase(space, center), 1.35)
                : undefined}
        {#if mark}
            <path d={mark} fill={TERRAIN_MARKS[space.terrain]}></path>
        {/if}
    {/each}
    {#each edges as [from, to], index (index)}
        <line
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={IMPASSABLE.color}
            stroke-width={IMPASSABLE.width}
            stroke-linecap="round"
        ></line>
    {/each}
    {#each cities as space (space.id)}
        {@const center = geometry.spaceCenter(space)}
        {@const urban = space.id === map.urbanZoneId}
        {#if (space.city?.value ?? 1) > 1}
            <text
                x={center.x}
                y={urban ? center.y + 56 : center.y + 28}
                class="value"
                class:urban
                text-anchor="middle">{space.city?.value}</text
            >
        {/if}
        {#if urban}
            <text x={center.x} y={center.y - 10} class="urban-name" text-anchor="middle"
                >{space.city?.name}</text
            >
        {:else if named.has(space.id) && space.city}
            {@const lines = cityNameLines(space.city.name)}
            <text
                x={center.x}
                y={center.y - 13 - (lines.length - 1) * 9}
                class="city-name"
                text-anchor="middle"
            >
                {#each lines as line, index (index)}
                    <tspan x={center.x} dy={index === 0 ? 0 : 10}>{line}</tspan>
                {/each}
            </text>
        {/if}
    {/each}
</g>

<style>
    .urban-name {
        font-family: 'Ostbahn Alegreya', Georgia, serif;
        font-size: 25px;
        font-weight: 700;
        fill: #2b2418;
    }

    .city-name {
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 9.5px;
        font-style: italic;
        fill: #2b2418;
        paint-order: stroke;
        stroke: rgba(248, 243, 228, 0.7);
        stroke-width: 2.5px;
    }

    .value {
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 17px;
        font-weight: 700;
        fill: #2b2418;
    }

    .value.urban {
        font-size: 22px;
    }
</style>
