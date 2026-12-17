<script lang="ts">
    import { RailroadId, SpaceKind, TERRAIN_COST, Terrain } from '@tabletop/preussische-ostbahn'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LEGEND_WIDTH, hexPoints } from '$lib/utils/boardGeometry.js'
    import { RAILROAD_STYLES, homeTint } from '$lib/utils/railroadStyle.js'
    import {
        APPROACH_HATCH_ID,
        CITY_FILL,
        HEX_STROKE,
        IMPASSABLE,
        START_FILL,
        TERRAIN_FILLS,
        TERRAIN_MARKS,
        URBAN_ZONE_FILL,
        terrainMarkPath
    } from '$lib/utils/terrainStyle.js'

    type SpaceRow = {
        kind: 'urban' | 'approach' | 'impassable' | 'start'
        label: string
        cost?: number
    }

    const gameSession = getGameSession()
    const map = $derived(gameSession.map)
    const { x, y } = $derived(gameSession.geometry.layout.legend)
    const width = LEGEND_WIDTH
    const SWATCH = 15
    const SWATCH_X = 30
    const TEXT_X = 54
    const TOP = 28
    const ROW = 34
    const TWO_LINE_ROW = 44
    const HOME = RAILROAD_STYLES[RailroadId.Bayerische].fill

    const TERRAIN_ROWS = [
        { terrain: Terrain.Plains, label: 'Plains' },
        { terrain: Terrain.Hills, label: 'Hills' },
        { terrain: Terrain.Mountains, label: 'Mountains' }
    ]

    const spaceRows: SpaceRow[] = $derived.by(() => {
        const rows: SpaceRow[] = []
        const urbanZone = map.urbanZoneId ? map.space(map.urbanZoneId) : undefined
        if (urbanZone?.city) {
            rows.push({
                kind: 'urban',
                label: urbanZone.city.name,
                cost: TERRAIN_COST[urbanZone.terrain]
            })
        }
        const approachCity = map.approachCityId ? map.space(map.approachCityId).city : undefined
        if (approachCity) {
            rows.push({
                kind: 'approach',
                label: `${approachCity.name} Approach`,
                cost: Math.min(
                    ...map.spaces
                        .filter((space) => space.kind === SpaceKind.Approach)
                        .map((space) => TERRAIN_COST[space.terrain])
                )
            })
        }
        if (map.impassable.length > 0) {
            rows.push({ kind: 'impassable', label: 'Impassable' })
        }
        if (map.startCityIds.length > 0) {
            rows.push({ kind: 'start', label: 'Start city' })
        }
        return rows
    })

    const sharedSpaces = $derived(map.definition.ruralCapacity > 1)
    const spaceRowsTop = TOP + TERRAIN_ROWS.length * ROW
    const citiesTop = $derived(spaceRowsTop + (spaceRows.length - 1) * ROW + TWO_LINE_ROW)
    const homeTop = $derived(citiesTop + 28 + 2 * TWO_LINE_ROW)
    const height = $derived(homeTop + (sharedSpaces ? TWO_LINE_ROW : 0) + 26)

    function hex(cx: number, cy: number, size: number = SWATCH): string {
        return hexPoints({ x: cx, y: cy }, size)
    }
</script>

<g transform={`translate(${x}, ${y})`} class="legend">
    <rect {width} {height} rx="8" class="paper"></rect>

    {#each TERRAIN_ROWS as row, index (row.terrain)}
        {@const cy = TOP + index * ROW}
        {@const mark = terrainMarkPath(row.terrain, SWATCH_X, cy + 4, 0.8)}
        <polygon
            points={hex(SWATCH_X, cy)}
            fill={TERRAIN_FILLS[row.terrain]}
            stroke={HEX_STROKE}
            stroke-width="0.8"
        ></polygon>
        {#if mark}
            <path d={mark} fill={TERRAIN_MARKS[row.terrain]}></path>
        {/if}
        <text x={TEXT_X} y={cy + 6} class="label">{row.label}</text>
        <text x={width - 14} y={cy + 6} class="cost" text-anchor="end"
            >${TERRAIN_COST[row.terrain]}</text
        >
    {/each}

    {#each spaceRows as row, index (row.kind)}
        {@const cy = spaceRowsTop + index * ROW}
        {#if row.kind === 'impassable'}
            <line
                x1={SWATCH_X - 12}
                y1={cy + 7}
                x2={SWATCH_X + 12}
                y2={cy - 7}
                stroke={IMPASSABLE.color}
                stroke-width={IMPASSABLE.width - 1}
                stroke-linecap="round"
            ></line>
        {:else}
            <polygon
                points={hex(SWATCH_X, cy)}
                fill={row.kind === 'urban'
                    ? URBAN_ZONE_FILL
                    : row.kind === 'start'
                      ? START_FILL
                      : TERRAIN_FILLS[Terrain.Plains]}
                stroke={HEX_STROKE}
                stroke-width="0.8"
            ></polygon>
            {#if row.kind === 'approach'}
                <polygon points={hex(SWATCH_X, cy)} fill={`url(#${APPROACH_HATCH_ID})`}></polygon>
            {/if}
        {/if}
        <text x={TEXT_X} y={cy + 6} class="label">{row.label}</text>
        {#if row.cost !== undefined}
            <text x={width - 14} y={cy + 6} class="cost" text-anchor="end">${row.cost}</text>
        {/if}
    {/each}

    <text x="14" y={citiesTop} class="section">Cities</text>
    <polygon
        points={hex(SWATCH_X, citiesTop + 28)}
        fill={CITY_FILL}
        stroke={HEX_STROKE}
        stroke-width="0.8"
    ></polygon>
    <path
        d={terrainMarkPath(Terrain.Hills, SWATCH_X, citiesTop + 32, 0.8)}
        fill={TERRAIN_MARKS[Terrain.Hills]}
    ></path>
    <text x={TEXT_X} y={citiesTop + 26} class="label">Terrain as marked,</text>
    <text x={TEXT_X} y={citiesTop + 44} class="note">+$1 per railroad there</text>

    <polygon
        points={hex(SWATCH_X, citiesTop + 72)}
        fill={CITY_FILL}
        stroke={HEX_STROKE}
        stroke-width="0.8"
    ></polygon>
    <text x={SWATCH_X} y={citiesTop + 78} class="value" text-anchor="middle">2</text>
    <text x={TEXT_X} y={citiesTop + 70} class="label">Income as marked,</text>
    <text x={TEXT_X} y={citiesTop + 88} class="note">otherwise $1</text>

    <polygon points={hex(SWATCH_X, homeTop)} fill={HOME}></polygon>
    <polygon points={hex(SWATCH_X, homeTop, SWATCH - 3.5)} fill={homeTint(HOME)}></polygon>
    <text x={TEXT_X} y={homeTop + 6} class="label">Home city</text>

    {#if sharedSpaces}
        <text x="14" y={homeTop + 40} class="label"
            >{map.definition.ruralCapacity} railroads per rural hex,</text
        >
        <text x="14" y={homeTop + 58} class="note">{map.definition.cityCapacity} per city</text>
    {/if}
</g>

<style>
    .paper {
        fill: #f8f3e4;
        stroke: #b9ab86;
        stroke-width: 1.5;
    }

    .section {
        font-family: 'Ostbahn Alegreya', Georgia, serif;
        font-size: 16px;
        font-weight: 700;
        fill: #1b2b44;
    }

    .label,
    .cost {
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 17px;
        fill: #2b2418;
    }

    .cost {
        font-weight: 700;
    }

    .note {
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 14px;
        fill: #5e5546;
    }

    .value {
        font-family: 'Ostbahn Baskerville', Georgia, serif;
        font-size: 16px;
        font-weight: 700;
        fill: #2b2418;
    }
</style>
