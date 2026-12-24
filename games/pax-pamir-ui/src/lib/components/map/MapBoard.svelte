<script lang="ts">
    import {
        CONNECTIONS,
        EMPIRES,
        EMPIRE_ADJECTIVES,
        PieceKind,
        REGIONS,
        REGION_NAMES,
        TargetKind,
        connectionName,
        rulerOf,
        samePiece,
        type Connection,
        type Empire,
        type Piece,
        type Region
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MAP_ART } from '$lib/utils/art.js'
    import type { Point } from '@tabletop/common'
    import {
        DISC,
        TAP,
        reach,
        spread,
        tapArea,
        turned,
        type MapLayout
    } from '$lib/utils/mapGeometry.js'
    import { EMPIRE_TONES } from '$lib/utils/palette.js'
    import type { MapAnimator } from '$lib/animators/mapAnimator.svelte.js'
    import Flights from './Flights.svelte'
    import UnitGroup from './UnitGroup.svelte'

    let {
        layout,
        tall = false,
        animator
    }: { layout: MapLayout; tall?: boolean; animator: MapAnimator } = $props()

    const session = getGameSession()
    const state = $derived(session.shownState)
    const units = $derived(animator.units)

    const armiesOf = (region: Region, empire: Empire) => units.armies[region]?.[empire] ?? 0
    const roadsOf = (connection: Connection, empire: Empire) =>
        units.roads[connection]?.[empire] ?? 0
    const tribesOf = (region: Region, playerId: string) => units.tribes[region]?.[playerId] ?? 0

    // Pieces the player may choose to give up or to move, which are always their own.
    const choices = $derived(
        session.canAct && !session.movedPiece
            ? [...session.placeSources, ...session.debtPieces]
            : []
    )
    const choosable = (piece: Piece) => choices.some((choice) => samePiece(choice, piece))

    function armyPress(region: Region, empire: Empire) {
        if (session.strikesArmy(region, empire)) {
            return () => session.strike({ kind: TargetKind.Army })
        }
        const unit = { kind: PieceKind.Army as const, region, empire }
        if (session.withdraws(unit)) return () => session.withdraw(unit)
        const piece: Piece = { kind: PieceKind.Army, region }
        return empire === session.myState?.loyalty && choosable(piece)
            ? () => session.choosePiece(piece)
            : undefined
    }
    function tribePress(region: Region, playerId: string) {
        if (session.strikesTribe(region, playerId)) {
            return () => session.strike({ kind: TargetKind.Tribe, playerId })
        }
        const unit = { kind: PieceKind.Tribe as const, region, playerId }
        if (session.withdraws(unit)) return () => session.withdraw(unit)
        const piece: Piece = { kind: PieceKind.Tribe, region }
        return playerId === session.myPlayerId && choosable(piece)
            ? () => session.choosePiece(piece)
            : undefined
    }
    function roadPress(connection: Connection, empire: Empire) {
        if (session.strikesRoad(connection) && empire === session.campaign?.defender) {
            return () => session.strike({ kind: TargetKind.Road, connection })
        }
        const unit = { kind: PieceKind.Road as const, connection, empire }
        if (session.withdraws(unit)) return () => session.withdraw(unit)
        const piece: Piece = { kind: PieceKind.Road, connection }
        return empire === session.myState?.loyalty && choosable(piece)
            ? () => session.choosePiece(piece)
            : undefined
    }

    const rulers = $derived(
        session.declared
            ? REGIONS.flatMap((region) => {
                  const ruler = rulerOf(state, region)
                  return ruler ? [{ region, playerId: ruler.playerId }] : []
              })
            : []
    )

    const march = $derived.by(() => {
        const from = session.campaign?.from
        const to = session.campaign?.to
        if (from === undefined || to === undefined) return undefined
        return reach(layout, from, to, 14)
    })

    const pressKey = (press: () => void) => (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        press()
    }
    const halfRoom = (y: number) => Math.sqrt(layout.radius ** 2 - y ** 2)
</script>

<!-- Discs under the units that can be pressed, all below the first of the pieces, so that where
     units stand close none hides its neighbor. -->
{#snippet discs(points: Point[])}
    {#each ['edge', 'face'] as part (part)}
        {#each points as { x, y }, index (index)}
            <circle
                class="disc {part}"
                cx={x}
                cy={y}
                r={(DISC + (part === 'edge' ? 1 : -1)) * layout.piece}
            ></circle>
        {/each}
    {/each}
{/snippet}

<svg
    viewBox="0 0 {layout.width} {layout.height}"
    width={layout.width}
    height={layout.height}
    class="map"
    role="group"
    aria-label="Map of Central Asia"
    data-testid="pp-map"
    {@attach animator.attach(layout)}
>
    <image
        href={tall ? MAP_ART.tall : MAP_ART.wide}
        width={layout.width}
        height={layout.height}
        preserveAspectRatio="none"
    ></image>

    {#if tall}
        <g class="roads">
            {#each CONNECTIONS as connection (connection)}
                {@const road = layout.roads[connection]}
                {#if road.lie !== road.turn}
                    {@const gap = road.lie === 0 ? { x: 47, y: 0 } : { x: 0, y: 37 }}
                    <path
                        class="dots"
                        d="M{road.center.x - gap.x} {road.center.y - gap.y}L{road.center.x +
                            gap.x} {road.center.y + gap.y}"
                    ></path>
                {:else}
                    <path
                        class="dots"
                        d="M{road.center.x - 77} {road.center.y + 71}L{road.center.x + 77} {road
                            .center.y - 71}"
                    ></path>
                {/if}
                <rect
                    class="space"
                    x={-road.length / 2}
                    y={-road.width / 2}
                    width={road.length}
                    height={road.width}
                    rx={road.width / 2}
                    transform="translate({road.center.x} {road.center.y}) rotate({road.turn})"
                ></rect>
            {/each}
        </g>
    {/if}

    {#each rulers as { region, playerId } (region)}
        {@const { x, y } = layout.regions[region]}
        {@const tones = session.tonesOf(playerId)}
        <g role="img" aria-label="{session.nameOf(playerId)} rules {REGION_NAMES[region]}">
            <circle class="rule edge" cx={x} cy={y} r={layout.radius + 8}></circle>
            <circle class="rule" cx={x} cy={y} r={layout.radius + 8} stroke={tones.face}></circle>
        </g>
    {/each}

    {#each REGIONS as region (region)}
        {@const { x, y } = layout.regions[region]}
        {@const press = () => session.pressRegion(region)}
        {#if session.pressableRegions.has(region)}
            <g
                class="region"
                role="button"
                tabindex="0"
                aria-label={REGION_NAMES[region]}
                onclick={press}
                onkeydown={pressKey(press)}
            >
                <circle cx={x} cy={y} r={layout.halo}></circle>
            </g>
        {/if}
        {#if session.campaign?.from === region || session.campaign?.to === region}
            <circle class="chosen" cx={x} cy={y} r={layout.halo}></circle>
        {/if}
    {/each}

    {#each CONNECTIONS as connection (connection)}
        {@const road = layout.roads[connection]}
        {#if session.openConnections.has(connection)}
            {@const press = () => session.placeRoad(connection)}
            <rect
                class="open"
                role="button"
                tabindex="0"
                aria-label="Build between {connectionName(connection)}"
                x={-road.length / 2}
                y={-road.width / 2}
                width={road.length}
                height={road.width}
                rx={road.width / 2}
                transform="translate({road.center.x} {road.center.y}) rotate({road.turn})"
                onclick={press}
                onkeydown={pressKey(press)}
            ></rect>
        {/if}
        {@const owners = EMPIRES.filter((empire) => roadsOf(connection, empire) > 0)}
        {@const spots = spread(
            owners.length,
            road.lie === road.turn ? 25 * layout.piece : 17 * layout.piece,
            road.length
        )}
        {@render discs(
            owners.flatMap((empire, index) =>
                roadPress(connection, empire) ? [turned(road, spots[index])] : []
            )
        )}
        {#each owners as empire, index (empire)}
            <UnitGroup
                at={turned(road, spots[index])}
                shape="road"
                tones={EMPIRE_TONES[empire]}
                count={roadsOf(connection, empire)}
                scale={layout.piece}
                lie={road.lie}
                label="{EMPIRE_ADJECTIVES[empire]} roads between {connectionName(
                    connection
                )}: {roadsOf(connection, empire)}"
                onpress={roadPress(connection, empire)}
            />
        {/each}
    {/each}

    {#if march}
        <g class="march">
            <path
                d="M{march[0].x} {march[0].y}L{march[1].x} {march[1].y}"
                marker-end="url(#pp-march)"
            ></path>
        </g>
        <defs>
            <marker
                id="pp-march"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="3.6"
                markerHeight="3.6"
                orient="auto"
            >
                <path d="M0 0L10 5L0 10Z" fill="#251c18"></path>
            </marker>
        </defs>
    {/if}

    {#each REGIONS as region (region)}
        {@const center = layout.regions[region]}
        {@const empires = EMPIRES.filter((empire) => armiesOf(region, empire) > 0)}
        {@const armySpots = spread(
            empires.length,
            27 * layout.piece,
            2 * halfRoom(layout.armyY + 10)
        )}
        {@const tribes = session.seats.filter((seat) => tribesOf(region, seat.playerId) > 0)}
        {@const tribeSpots = spread(
            tribes.length,
            25 * layout.piece,
            2 * halfRoom(layout.cubeY) + 12
        )}
        {@const armyRow = armySpots.filter((_, index) => armyPress(region, empires[index]))}
        {@const tribeRow = tribeSpots.filter((_, index) =>
            tribePress(region, tribes[index].playerId)
        )}
        <!-- Where both rows can be pressed, the line between them is midway. -->
        {@const both = armyRow.length > 0 && tribeRow.length > 0}
        {@const apart = (layout.cubeY - layout.armyY) / 2}
        {@render discs([
            ...armyRow.map((x) => ({ x: center.x + x, y: center.y + layout.armyY })),
            ...tribeRow.map((x) => ({ x: center.x + x, y: center.y + layout.cubeY }))
        ])}
        {#each empires as empire, index (empire)}
            <UnitGroup
                at={{ x: center.x + armySpots[index], y: center.y + layout.armyY }}
                shape="army"
                tones={EMPIRE_TONES[empire]}
                count={armiesOf(region, empire)}
                scale={layout.piece}
                label="{EMPIRE_ADJECTIVES[empire]} armies in {REGION_NAMES[region]}: {armiesOf(
                    region,
                    empire
                )}"
                tap={tapArea(armySpots[index], armyRow, both ? TAP - apart : TAP / 2)}
                onpress={armyPress(region, empire)}
            />
        {/each}
        {#each tribes as seat, index (seat.playerId)}
            <UnitGroup
                at={{ x: center.x + tribeSpots[index], y: center.y + layout.cubeY }}
                shape="cube"
                tones={seat.tones}
                count={tribesOf(region, seat.playerId)}
                scale={layout.piece}
                label="Tribes of {seat.name} in {REGION_NAMES[region]}: {tribesOf(
                    region,
                    seat.playerId
                )}"
                tap={tapArea(tribeSpots[index], tribeRow, both ? apart : TAP / 2)}
                onpress={tribePress(region, seat.playerId)}
            />
        {/each}
    {/each}

    <Flights {animator} {layout} />
</svg>

<style>
    .map {
        display: block;
        user-select: none;
    }
    .dots {
        fill: none;
        stroke: #4a4236;
        stroke-width: 2.6;
        stroke-dasharray: 0.1 6;
        stroke-linecap: round;
    }
    .space {
        fill: #e6d9bb;
        stroke: #4a4236;
        stroke-width: 2.4;
        stroke-dasharray: 0.1 5.6;
        stroke-linecap: round;
    }
    .rule {
        fill: none;
        stroke-width: 8;
    }
    .rule.edge {
        stroke: #251c18;
        stroke-width: 10.5;
    }
    .region circle {
        fill: rgb(255 250 240 / 0.12);
        stroke: #251c18;
        stroke-width: 5;
        stroke-dasharray: 16 9;
        cursor: pointer;
    }
    .region:focus-visible circle {
        fill: rgb(255 205 120 / 0.38);
    }
    .region,
    .open {
        outline: none;
        cursor: pointer;
    }
    .chosen {
        fill: none;
        stroke: #251c18;
        stroke-width: 7;
        pointer-events: none;
    }
    .open {
        fill: #fffaf0;
        stroke: #251c18;
        stroke-width: 4;
    }
    .open:focus-visible {
        fill: #ffd98f;
    }
    /* A finger leaves its hover behind. */
    @media (hover: hover) {
        .region:hover circle {
            fill: rgb(255 205 120 / 0.38);
        }
        .open:hover {
            fill: #ffd98f;
        }
    }
    .disc {
        fill: #120c0e;
        pointer-events: none;
    }
    .disc.face {
        fill: #fffaf0;
    }
    .march path {
        fill: none;
        stroke: #251c18;
        stroke-width: 9;
        pointer-events: none;
    }
    .march {
        pointer-events: none;
    }
</style>
