<script lang="ts" module>
    import type { Land } from '@tabletop/roads-and-boats'
    import { boxOf } from '$lib/map/geometry.js'

    // Layout size of the board against its own units.
    export const MAP_SCALE = 0.42

    export function mapBox(land: Land) {
        return boxOf(
            land.tiles.map(({ id }) => id),
            26
        )
    }
</script>

<script lang="ts">
    import {
        buildingKey,
        pileKey,
        standKey,
        travelerKey,
        wallKey
    } from '$lib/animators/boardChange.js'
    import type { Standing } from '$lib/map/arrangement.js'
    import { visualClientRect } from '@tabletop/frontend-components'
    import { tileOf } from '@tabletop/roads-and-boats'
    import { BUILDING_SIZE, anatomyOf } from '$lib/map/anatomy.js'
    import { TILE_RADIUS, TILE_WIDTH, hexPath, tileCenter, type Point } from '$lib/map/geometry.js'
    import { dockPlank } from '$lib/map/ways.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BuildingPiece from './BuildingPiece.svelte'
    import GoodsPile from './GoodsPile.svelte'
    import HomeMark from './HomeMark.svelte'
    import LineGhost from './LineGhost.svelte'
    import MapGround from './MapGround.svelte'
    import MapMarks from './MapMarks.svelte'
    import MapTargets from './MapTargets.svelte'
    import MapWays from './MapWays.svelte'
    import TransporterStand from './TransporterStand.svelte'
    import WallBar from './WallBar.svelte'

    const session = getGameSession()
    const { map, cargo, animator } = session

    const { land } = $derived(session)
    // As drawn: ahead of the session's own state while pieces move.
    const gameState = $derived(map.pieces)
    const box = $derived(mapBox(land))

    const buildings = $derived(
        gameState.buildings.map((building) => {
            const tile = tileOf(building.place)
            const ground = anatomyOf(land, tile).grounds.find(
                ({ place }) => place === building.place
            )
            const index = gameState.buildingsOn(tile).indexOf(building)
            const at = ground?.sites[index] ?? ground?.node ?? tileCenter(tile)
            return { building, at, size: ground?.siteSize ?? BUILDING_SIZE }
        })
    )
    const homes = $derived(
        gameState.players.flatMap(({ playerId, home }) => {
            if (home === undefined) return []
            const { x, y } = tileCenter(tileOf(home))
            return [{ playerId, x, y: y - TILE_RADIUS + 46 }]
        })
    )
    const { piles } = $derived(map.arrangement)
    const underWay = $derived(new Set(animator.travelers.map(({ id }) => id)))
    const standing = $derived(
        underWay.size === 0
            ? map.arrangement.standing
            : map.arrangement.standing.flatMap((stand) => {
                  const transporters = stand.transporters.filter(({ id }) => !underWay.has(id))
                  return transporters.length > 0 ? [{ ...stand, transporters }] : []
              })
    )
    const isHeld = $derived(({ transporters }: Standing) =>
        transporters.some(({ id }) => id === cargo.hand?.id || id === session.movement.rider?.id)
    )

    const marked = $derived(new Set(map.marks.map(({ tile }) => tile)))
    const isChoice = $derived(map.choosing || (session.production.open && marked.size > 0))
    const shade = $derived(
        isChoice && !animator.presenting
            ? land.tiles
                  .filter(({ id }) => !marked.has(id) && id !== map.source)
                  .map(({ id }) => hexPath(id, -1))
                  .join('')
            : ''
    )
    const tiles = $derived(land.tiles.map(({ id }) => hexPath(id)).join(''))
    const framed = $derived(map.source ?? session.focus)

    let svg: SVGSVGElement | undefined = $state()

    function press(event: MouseEvent) {
        if (!svg) return
        const drawn = visualClientRect(svg)
        const scale = drawn.width / box.width
        const point: Point = {
            x: box.x + (event.clientX - drawn.left) / scale,
            y: box.y + (event.clientY - drawn.top) / scale
        }
        const byMouse = event instanceof PointerEvent && event.pointerType === 'mouse'
        map.pressed(point, TILE_WIDTH * scale, byMouse ? 'mouse' : 'touch')
    }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<svg
    bind:this={svg}
    class="map"
    width={box.width * MAP_SCALE}
    height={box.height * MAP_SCALE}
    viewBox="{box.x} {box.y} {box.width} {box.height}"
    role="group"
    tabindex="-1"
    aria-label="The map"
    onclick={press}
    {@attach animator.attach}
>
    <MapGround {land} />
    <MapWays {gameState} {land} />
    {#if shade}<path class="shade" class:light={!map.choosing} d={shade}></path>{/if}
    {#if !animator.presenting}
        <MapMarks marks={map.marks} />
        {#if framed}
            <path class="frame" d={hexPath(framed, 8)}></path>
            <path class="frame-core" d={hexPath(framed, 8)}></path>
        {/if}
    {/if}
    {#each gameState.walls as wall (wall.edge)}
        <g {@attach animator.piece(wallKey(wall.edge))}><WallBar {wall} /></g>
    {/each}
    {#if !animator.presenting}
        {#each map.lines as { work, spot } (spot.key)}
            <LineGhost {work} {land} />
        {/each}
    {/if}
    {#each buildings as { building, at, size } (building.id)}
        <g {@attach animator.piece(buildingKey(building.id))}>
            <BuildingPiece {building} x={at.x} y={at.y} {size} />
        </g>
    {/each}
    {#each homes as { playerId, x, y } (playerId)}
        <HomeMark fill={session.colorOf(playerId)} {x} {y} />
    {/each}
    {#each piles as pile (pile.key)}
        <g {@attach animator.piece(pileKey(pile))}>
            <GoodsPile {...pile} x={pile.at.x} y={pile.at.y} />
        </g>
    {/each}
    {#each standing as stand (stand.key)}
        <g {@attach animator.piece(standKey(stand))}>
            {#if stand.dock !== undefined}
                <path class="plank-edge" d={dockPlank(stand.dock, stand.at)}></path>
                <path class="plank" d={dockPlank(stand.dock, stand.at)}></path>
            {/if}
            <TransporterStand {stand} held={isHeld(stand)} />
        </g>
    {/each}
    {#each animator.travelers as { id, stand } (id)}
        <g {@attach animator.piece(travelerKey(id))}><TransporterStand {stand} /></g>
    {/each}
    {#if !animator.presenting}<MapTargets />{/if}
    <path class="tiles" d={tiles}></path>
</svg>

<style>
    .map {
        display: block;
        font-family: var(--rb-body);
        font-variant-numeric: lining-nums;
        user-select: none;
        -webkit-user-select: none;
        pointer-events: none;
    }

    .tiles {
        fill: none;
        pointer-events: all;
        cursor: pointer;
    }

    .map:focus {
        outline: none;
    }

    .shade {
        fill: #1a1512;
        fill-opacity: 0.46;
    }

    .light {
        fill-opacity: 0.3;
    }

    .frame,
    .frame-core {
        fill: none;
        stroke: #fff;
        stroke-width: 26;
        stroke-linejoin: round;
    }

    .frame-core {
        stroke: #1d1713;
        stroke-width: 15;
    }

    .plank-edge {
        stroke: #1d1713;
        stroke-width: 20;
    }

    .plank {
        stroke: #a9713c;
        stroke-width: 13;
    }
</style>
