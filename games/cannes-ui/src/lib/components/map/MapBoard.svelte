<script lang="ts" module>
    const MAP_SCALE = 0.5
    export const MAX_FIT_SCALE = 1.5
</script>

<script lang="ts">
    import {
        type Hex,
        hexKey,
        isParty,
        linkKey,
        MachineState,
        tileDefinition,
        type HydratedCannesGameState
    } from '@tabletop/cannes'
    import { cigarKey, rodKey, SHIP_KEY, shipSpot, tileKey } from '$lib/animators/boardChange.js'
    import { cannesArt, tileArt } from '$lib/images/art.js'
    import {
        boxAround,
        boxClearOf,
        edgePath,
        HEX_HEIGHT,
        HEX_WIDTH,
        hexCenter,
        hexPath,
        type Corners,
        type Extent
    } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pressedBy } from '../pressedBy.js'
    import CigarPiece from './CigarPiece.svelte'
    import MapTargets from './MapTargets.svelte'
    import PlaceKeys from './PlaceKeys.svelte'
    import PuffMark from './PuffMark.svelte'
    import RodPiece from './RodPiece.svelte'
    import ShipPiece from './ShipPiece.svelte'

    let { viewScale, stage, corners }: { viewScale: number; stage: Extent; corners: Corners } =
        $props()

    const session = getGameSession()
    const { animator } = session

    const gameState: HydratedCannesGameState = $derived(animator.pieces)
    const town = $derived(gameState.town())
    const hexes = $derived(town.hexes())
    // Room for the tiles still to come, so that the map only grows when one is laid at its edge. A
    // phone has no room for that once the tiles are laid.
    const isCropped = $derived(
        session.layout.compact &&
            gameState.machineState !== MachineState.DrawingTiles &&
            gameState.machineState !== MachineState.LayingTiles
    )
    const box = $derived.by(() => {
        const all = isCropped ? hexes : [...hexes, ...town.openHexes()]
        const box = boxAround(all, isCropped ? 16 : 4)
        return boxClearOf(corners, all, box, stage, MAX_FIT_SCALE * MAP_SCALE)
    })
    const seams = $derived(town.lots.map(({ hex }) => hexPath(hex)).join(''))
    const cardboard = $derived(hexes.map((hex) => hexPath(hex)).join(''))
    const ship = $derived(shipSpot(gameState))

    const usable: Hex[] = $derived.by(() => {
        const { network, usable: lots, ports } = session
        if (session.sailing) {
            const from = town.lots.find(({ tile }) => tile.id === gameState.shipAt)
            return [...ports.flat(), ...(from ? [from] : [])].map(({ hex }) => hex)
        }
        if (!session.producing) return []
        return [
            ...lots.map(({ hex }) => hex),
            ...(network?.reachesCannes() ? town.cannes.flat() : [])
        ]
    })
    const shade = $derived.by(() => {
        if (usable.length === 0) return ''
        const lit = new Set(usable.map(hexKey))
        return hexes
            .filter((hex) => !lit.has(hexKey(hex)))
            .map((hex) => hexPath(hex, -1))
            .join('')
    })
    const reached: Hex[] = $derived.by(() => {
        const { network } = session
        if (!session.networkOpen || !network || session.tile !== undefined) return []
        return hexes.filter((hex) => network.reachesHex(hex))
    })
    const atWork = $derived(
        session.producing
            ? session.workshops.flatMap(({ ready, recipe }) => {
                  const lot = town.lots.find(({ tile }) => tile.id === ready)
                  return lot ? [{ hex: lot.hex, output: recipe.output, name: lot.tile.name }] : []
              })
            : []
    )
    const inspected = $derived.by(() => {
        const { inspected } = session
        if (inspected === undefined) return []
        return inspected === 'cannes' ? town.cannes.flat() : [inspected.hex]
    })

    function inspect(hex: Hex) {
        const lot = town.lotAt(hex)
        session.inspect(lot ?? 'cannes')
    }
</script>

<svg
    class="map"
    width={box.width * MAP_SCALE}
    height={box.height * MAP_SCALE}
    viewBox="{box.x} {box.y} {box.width} {box.height}"
    role="group"
    aria-label="The map"
    {@attach animator.attach}
>
    <path class="cardboard" d={cardboard} transform="translate(3 9)"></path>
    {#each town.cannes as [west] (hexKey(west))}
        {@const { x, y } = hexCenter(west)}
        <image
            href={cannesArt}
            x={x - HEX_WIDTH / 2}
            y={y - HEX_HEIGHT / 2}
            width={HEX_WIDTH * 2}
            height={HEX_HEIGHT}
            preserveAspectRatio="none"
        ></image>
    {/each}
    {#each town.cannes as halves (hexKey(halves[0]))}<path class="seam" d={edgePath(halves)}
        ></path>{/each}
    {#each gameState.tiles as { tileId, hex, turns } (tileId)}
        {@const { x, y } = hexCenter(hex)}
        <g {@attach animator.piece(tileKey(tileId))}>
            <image
                href={tileArt(tileId)}
                x={x - HEX_WIDTH / 2}
                y={y - HEX_HEIGHT / 2}
                width={HEX_WIDTH}
                height={HEX_HEIGHT}
                preserveAspectRatio="none"
                transform={isParty(tileDefinition(tileId)) && turns > 0
                    ? `rotate(${turns * 60} ${x.toFixed(2)} ${y.toFixed(2)})`
                    : undefined}
            ></image>
        </g>
    {/each}
    <path class="seam" d={seams}></path>

    {#if shade}<path class="shade" d={shade}></path>{/if}
    {#if reached.length > 0}
        <path class="around" d={edgePath(reached)}></path>
        <path class="around-core" d={edgePath(reached)}></path>
    {/if}

    {#each hexes as hex (hexKey(hex))}
        <path
            class="ground"
            d={hexPath(hex)}
            role="button"
            tabindex="-1"
            aria-label="About {town.lotAt(hex)?.tile.name ?? 'Cannes'}"
            data-ground={hexKey(hex)}
            onclick={() => inspect(hex)}
            onkeydown={pressedBy(() => inspect(hex))}
        ></path>
    {/each}
    {#each atWork as { hex, output, name } (hexKey(hex))}
        <path
            class="ready"
            d={hexPath(hex, 6)}
            role="button"
            tabindex="0"
            aria-label="Use {name}"
            data-ready={hexKey(hex)}
            onclick={() => session.make(output)}
            onkeydown={pressedBy(() => session.make(output))}
        ></path>
    {/each}
    {#each inspected as hex (hexKey(hex))}<path class="looked-at" d={hexPath(hex, 5)}></path>{/each}

    {#each gameState.cigars as cigar (linkKey(cigar))}
        <g class="piece" {@attach animator.piece(cigarKey(cigar))}><CigarPiece link={cigar} /></g>
    {/each}
    {#each gameState.players as { playerId, rods } (playerId)}
        {#each rods as rod (linkKey(rod))}
            <g class="piece" {@attach animator.piece(rodKey(playerId, rod))}
                ><RodPiece link={rod} fill={session.colorOf(playerId)} /></g
            >
        {/each}
    {/each}
    {#if ship}<g class="piece" {@attach animator.piece(SHIP_KEY)}><ShipPiece at={ship} /></g>{/if}

    {#if !animator.presenting}
        <MapTargets />
        <PlaceKeys {box} scale={viewScale * MAP_SCALE} />
    {/if}
    {#each animator.puffs as puff (puff.key)}
        <g class="piece" {@attach animator.piece(puff.key)}><PuffMark {puff} /></g>
    {/each}
</svg>

<style>
    .map {
        display: block;
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
    }

    .cardboard {
        fill: #75837c;
    }

    .seam {
        fill: none;
        stroke: var(--cn-ink);
        stroke-width: 3;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .shade {
        fill: #1d1a1f;
        fill-opacity: 0.62;
        pointer-events: none;
    }

    .around,
    .around-core {
        fill: none;
        stroke: var(--cn-ink);
        stroke-width: 15;
        stroke-linecap: round;
        pointer-events: none;
    }

    .around-core {
        stroke: #fff;
        stroke-width: 8;
    }

    .ground {
        fill: #fff;
        fill-opacity: 0;
        cursor: pointer;
    }

    .ground:focus {
        outline: none;
    }

    .ready {
        fill: #fff;
        fill-opacity: 0;
        stroke: var(--cn-gold);
        stroke-width: 12;
        stroke-linejoin: round;
        cursor: pointer;
    }

    .ready:focus {
        outline: none;
    }

    .ready:focus-visible {
        stroke: #fff;
    }

    .looked-at {
        fill: none;
        stroke: #fff;
        stroke-width: 11;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .piece {
        pointer-events: none;
    }

    @media (hover: hover) {
        .ready:hover {
            fill-opacity: 0.2;
        }
    }
</style>
