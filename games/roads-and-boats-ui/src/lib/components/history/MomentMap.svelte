<script lang="ts">
    import { edgeSides, holdsShows, showsAt } from '@tabletop/roads-and-boats'
    import type { Moment } from '$lib/history/moment.js'
    import type { Standing } from '$lib/map/arrangement.js'
    import { homeTiles, sitedBuildings } from '$lib/map/fixtures.js'
    import { edgeMiddle, hexPath, homeSpot, sideAngle, signSpot } from '$lib/map/geometry.js'
    import { arrowAlong } from '$lib/map/trail.js'
    import { beside, bridgeSpan, lanePoints, wayPath } from '$lib/map/ways.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingBody } from '$lib/pieces/buildingBody.js'
    import BuildingPiece from '../board/BuildingPiece.svelte'
    import DockPlank from '../board/DockPlank.svelte'
    import GoodsPile from '../board/GoodsPile.svelte'
    import HomeMark from '../board/HomeMark.svelte'
    import { MAP_SCALE, mapBox } from '../board/MapBoard.svelte'
    import MapGround from '../board/MapGround.svelte'
    import MapWays from '../board/MapWays.svelte'
    import ShowSign from '../board/ShowSign.svelte'
    import TransporterStand from '../board/TransporterStand.svelte'
    import WallBar from '../board/WallBar.svelte'

    let { moment }: { moment: Moment } = $props()

    const session = getGameSession()

    const { state, arrangement, trace, trails, gone, yielded } = $derived(moment)
    const land = $derived(state.land())
    const box = $derived(mapBox(land))
    const buildings = $derived(sitedBuildings(state, land))
    const homes = $derived(homeTiles(state))

    const isMarked = $derived(({ transporters, rider }: Standing) =>
        [...transporters, rider].some((one) => one && trace.transporters.includes(one.id))
    )
    const [marked, others] = $derived([
        arrangement.standing.filter(isMarked),
        arrangement.standing.filter((stand) => !isMarked(stand))
    ])
    const built = $derived(
        buildings.filter(({ building }) => trace.buildings.includes(building.id))
    )
    const shade = $derived(
        trace.tiles.length === 0
            ? ''
            : land.tiles
                  .filter(({ id }) => !trace.tiles.includes(id))
                  .map(({ id }) => hexPath(id, -1))
                  .join('')
    )
    // Under what was built, a ring of ink and white as wide as itself and a little more.
    const newLines = $derived([
        ...trace.roads.map((id) => ({
            key: `road ${id}`,
            path: wayPath(lanePoints(land, land.lane(id))),
            width: 42
        })),
        ...trace.powerLines.map((id) => ({
            key: `power line ${id}`,
            path: wayPath(beside(lanePoints(land, land.lane(id)), 27)),
            width: 11
        }))
    ])
    const arrows = $derived(
        trails.flatMap(({ from, way, flies }) => {
            const arrow = arrowAlong(way)
            const [{ id, playerId }] = from.transporters
            return arrow ? [{ id, ...arrow, flies, fill: session.colorOf(playerId) }] : []
        })
    )
</script>

{#snippet halo(width: number, height: number)}
    <rect
        class="ink"
        x={-width / 2 - 15}
        y={-height / 2 - 15}
        width={width + 30}
        height={height + 30}
        rx="14"
    ></rect>
    <rect
        class="white"
        x={-width / 2 - 11}
        y={-height / 2 - 11}
        width={width + 22}
        height={height + 22}
        rx="10"
    ></rect>
{/snippet}

<svg
    class="past"
    width={box.width * MAP_SCALE}
    height={box.height * MAP_SCALE}
    viewBox="{box.x} {box.y} {box.width} {box.height}"
    role="img"
    aria-label="The map at that time"
>
    <MapGround {land} />
    {#each newLines as { key, path, width } (key)}
        <path class="line-ink" d={path} stroke-width={width + 30}></path>
        <path class="line-white" d={path} stroke-width={width + 22}></path>
    {/each}
    {#each trace.bridges as bridge (bridge)}
        {@const { middle, angle, length } = bridgeSpan(land, bridge)}
        <g transform="translate({middle.x} {middle.y}) rotate({angle})">
            {@render halo(length + 10, 64)}
        </g>
    {/each}
    <MapWays gameState={state} {land} />
    {#each trace.walls as edge (edge)}
        {@const { x, y } = edgeMiddle(edge)}
        <g transform="translate({x} {y}) rotate({sideAngle(edgeSides(edge)[0].side) + 90})">
            {@render halo(168, 30)}
        </g>
    {/each}
    {#each state.walls as wall (wall.edge)}<WallBar {wall} />{/each}
    {#each built as { building, at, size } (building.id)}
        {@const { width, height } = buildingBody(building, size)}
        <g transform="translate({at.x} {at.y})">{@render halo(width, height)}</g>
    {/each}
    {#each buildings as { building, at, size } (building.id)}
        <BuildingPiece {building} x={at.x} y={at.y} {size} />
    {/each}
    {#each homes as { playerId, tile } (playerId)}
        <HomeMark fill={session.colorOf(playerId)} {...homeSpot(tile)} />
        {#if holdsShows(state)}
            <ShowSign shows={showsAt(state, playerId)} {...signSpot(tile)} />
        {/if}
    {/each}
    {#each others as stand (stand.key)}
        <DockPlank {stand} />
        <TransporterStand {stand} />
    {/each}
    {#each arrangement.piles as pile (pile.key)}
        <GoodsPile {pile} more={yielded?.(pile.place, pile.good)} />
    {/each}
    <path class="shade" d={shade}></path>
    {#each [...trails.map(({ from }) => from), ...gone] as stand (stand.key)}
        <g class="ghost"><TransporterStand {stand} /></g>
    {/each}
    {#each arrows as { id, shaft, head } (id)}
        <path class="shaft-ink" d={shaft}></path>
        <path class="head-ink" d={head}></path>
    {/each}
    {#each arrows as { id, shaft, head, fill, flies } (id)}
        <path class="shaft" class:flies d={shaft} style:stroke={fill}></path>
        <path class="head" d={head} style:fill></path>
    {/each}
    {#each marked as stand (stand.key)}
        <DockPlank {stand} />
        <TransporterStand {stand} held />
    {/each}
</svg>

<style>
    .past {
        display: block;
        font-family: var(--rb-body);
        font-variant-numeric: lining-nums;
        user-select: none;
        -webkit-user-select: none;
    }

    path {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .shade {
        fill: #1a1512;
        fill-opacity: 0.5;
    }

    .ink {
        fill: #1d1713;
    }

    .white {
        fill: #fff;
    }

    .line-ink {
        stroke: #1d1713;
    }

    .line-white {
        stroke: #fff;
    }

    .ghost {
        opacity: 0.5;
    }

    .shaft-ink {
        stroke: #1d1713;
        stroke-width: 26;
    }

    .head-ink {
        fill: #1d1713;
        stroke: #1d1713;
        stroke-width: 12;
    }

    .shaft {
        stroke-width: 14;
    }

    .flies {
        stroke-linecap: butt;
        stroke-dasharray: 30 16;
    }
</style>
