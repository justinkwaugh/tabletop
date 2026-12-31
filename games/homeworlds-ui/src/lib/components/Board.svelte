<script lang="ts">
    import { pieceSize, type PieceKind, PyramidColor, type PyramidSize } from '@tabletop/homeworlds'
    import { PLASTIC_INK } from '$lib/board/ink.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { towerKey } from '$lib/model/session.svelte.js'
    import { onTable } from '$lib/board/view.js'
    import { starName } from '$lib/board/starNames.js'
    import { drawPyramid, PYRAMID_BASE } from '$lib/board/pyramid.js'
    import type { SystemPlacement } from '$lib/board/layout.js'
    import { badgeSpot, towerMark, towerOutline } from '$lib/board/bank.js'
    import { lanePath, lanesOf } from '$lib/board/lanes.js'
    import { roundedOutline, shipFootprint } from '$lib/board/marks.js'
    import type { Point } from '@tabletop/common'
    import Pyramid from './Pyramid.svelte'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { ms } from '$lib/animators/tempo.js'
    import { drawOrder, liftOf, type DrawnPiece } from '$lib/board/pieces.js'
    import { labelSpot, ringDashLength, ringPoints } from '$lib/board/stage.js'
    import { NO_LAST_TURN, placedBlasts, placedRoutes } from '$lib/board/lastTurn.js'

    // How far each mark stands off its piece's footprint, in table units.
    const SHIP_MARGIN = 7
    // A move target's ring is dashed, 7 on and 5 off, in whole dashes all round.
    const RING_DASH = 12

    const SIZE_NAME = ['', 'Small', 'Medium', 'Large']
    const TRAVEL_INK = PLASTIC_INK[PyramidColor.Yellow]

    // Whether the board fills the screen, in the wrapper's full-screen dialog.
    let { expanded = false }: { expanded?: boolean } = $props()

    const session = getGameSession()
    const animator = new BoardAnimator(session)
    // Whether a step is playing on the board, read by the table so pieces flying above the board
    // aren't cut off. Reactive, as the animator's own state.
    export function isPlaying(): boolean {
        return animator.playing
    }
    const view = $derived(session.view)
    const layout = $derived(animator.layout)

    // Still pieces far first; pieces in flight over everything, the Bank's counts too, so they pass
    // over what they cross.
    // A piece come down from flight takes its place in the order where it lands.
    const stillPieces: DrawnPiece[] = $derived.by(() => {
        const still = [...animator.pieces.values()].filter(
            (drawn) => !animator.flying.has(drawn.piece)
        )
        const drawn = new Map(still.map((piece) => [piece.piece, piece]))
        return drawOrder(still.map((piece) => animator.orderedAt(piece))).map((piece) =>
            drawn.get(piece.piece)!
        )
    })
    const flyingPieces: DrawnPiece[] = $derived(
        drawOrder([...animator.pieces.values()].filter((drawn) => animator.flying.has(drawn.piece)))
    )
    const pieces: DrawnPiece[] = $derived([...stillPieces, ...flyingPieces])
    // Each still star nested on another, a tower's in the Bank or a binary star's, and the one it
    // is nested on: the next lower at its spot.
    const nestedOn: ReadonlyMap<number, DrawnPiece> = $derived.by(() => {
        const spots = new Map<string, DrawnPiece[]>()
        for (const drawn of stillPieces) {
            if (drawn.pose.kind !== 'star') continue
            const spot = `${drawn.x} ${drawn.y}`
            spots.set(spot, [...(spots.get(spot) ?? []), drawn])
        }
        const below = new Map<number, DrawnPiece>()
        for (const stack of spots.values()) {
            const upward = stack.toSorted((a, b) => liftOf(a) - liftOf(b))
            for (const [index, drawn] of upward.entries()) {
                const under = upward[index - 1]
                if (under && liftOf(drawn) > liftOf(under)) below.set(drawn.piece, under)
            }
        }
        return below
    })

    // On a stack's near right corner, where it covers least of the pieces.
    const cornerOf = (x: number, y: number, size: PyramidSize) => {
        const reach = PYRAMID_BASE[size] * 0.42
        return onTable(view, x + reach, y - reach)
    }

    // Every tower in the Bank wears its count, nested pyramids being hard to count at a glance.
    // While a move plays a count changes only as a piece lifts off its tower or lands on it.
    const towerCounts = $derived.by(() => {
        const all = [...animator.pieces.values()]
        return layout.towers.map((tower) => {
            const here = (drawn: DrawnPiece) =>
                drawn.color === tower.color && drawn.size === tower.size
            const count = all.filter(
                (drawn) =>
                    here(drawn) &&
                    (animator.flying.has(drawn.piece) || animator.landed.has(drawn.piece)
                        ? animator.leavingBank.has(drawn.piece) ||
                          animator.reachedBank.has(drawn.piece)
                        : drawn.role === 'bank')
            ).length
            return { tower, count }
        })
    })
    const bankCounts = $derived(
        towerCounts
            .filter(({ count }) => count > 0)
            .map(({ tower, count }) => ({
                key: towerKey(tower),
                color: tower.color,
                count,
                at: badgeSpot(view, towerCounts, tower, count)
            }))
    )

    // Each tower's tap area is the tower as drawn with its mark, far towers first so a nearer one
    // takes what it covers.
    const towerHits = $derived(
        towerCounts
            .filter(({ tower }) => session.towerTargets.has(towerKey(tower)))
            .map(({ tower, count }) => ({
                tower,
                points: towerOutline(view, tower, Math.max(1, count))
                    .map((point) => `${point.x},${point.y}`)
                    .join(' '),
                near: onTable(view, tower.x, tower.y).y
            }))
            .toSorted((a, b) => a.near - b.near)
    )

    // Seen from straight above, pieces of one size stacked in one spot look like one, so a
    // homeworld of two stars the same size wears its count too.
    const stackCounts = $derived.by(() => {
        if (!view.flat) return []
        const stacks = new Map<
            string,
            {
                x: number
                y: number
                size: PyramidSize
                color: PyramidColor
                count: number
                lead: number
            }
        >()
        for (const drawn of pieces) {
            if (
                drawn.role !== 'star' ||
                animator.flying.has(drawn.piece) ||
                animator.landed.has(drawn.piece)
            )
                continue
            const key = `${drawn.x},${drawn.y},${drawn.size}`
            const stack = stacks.get(key)
            if (stack) stack.count += 1
            else
                stacks.set(key, {
                    x: drawn.x,
                    y: drawn.y,
                    size: drawn.size,
                    color: drawn.color,
                    count: 1,
                    lead: drawn.piece
                })
        }
        return [...stacks.entries()]
            .filter(([, stack]) => stack.count > 1)
            .map(([key, stack]) => ({ key, ...stack, at: cornerOf(stack.x, stack.y, stack.size) }))
    })

    // Full screen centres the board in its box. Where the box is taller than the board, the board
    // takes the box's shape, empty below, so it stands under the prompt and the spare room falls
    // by the controls.
    // Table units above the board a flying piece can reach: the highest arc (the animator's
    // FLIGHT.highest, 110) with a Large standing on it.
    const FLIGHT_ROOM = 200
    const frameHeight = $derived(
        expanded && session.boardBox !== undefined
            ? Math.max(layout.frame.height, layout.frame.width / session.boardBox)
            : layout.frame.height
    )

    function at(x: number, y: number): string {
        const point = onTable(view, x, y)
        return `translate(${point.x} ${point.y})`
    }

    const lanes = $derived(lanesOf(layout))

    const selectedSystem = $derived(
        session.selectedShip === undefined
            ? undefined
            : layout.systems.find((system) =>
                  system.ships.some((ship) => ship.piece === session.selectedShip)
              )
    )

    function laneState(from: SystemPlacement, to: SystemPlacement): 'open' | 'quiet' {
        const source = selectedSystem?.id
        if (!session.choosing || source === undefined || session.moveTargets.size === 0) {
            return 'quiet'
        }
        return (from.id === source && session.moveTargets.has(to.id)) ||
            (to.id === source && session.moveTargets.has(from.id))
            ? 'open'
            : 'quiet'
    }

    const shipsById = $derived(
        new Map(layout.systems.flatMap((system) => system.ships.map((ship) => [ship.piece, ship])))
    )

    const selectable = $derived(session.shipPowers)

    // The last turn's marks wait for each step to land, and for a replay to finish: between its
    // steps the board shows the turn before, whose marks would flash up.
    const lastTurn = $derived(
        animator.playing || session.history.replaying ? NO_LAST_TURN : session.lastTurn
    )
    const lastRoutes = $derived(
        placedRoutes(lastTurn, layout, lanes).map((route) => ({
            key: route.key,
            path: lanePath(view, route.points),
            from: onTable(view, route.start.x, route.start.y),
            to: onTable(view, route.end.x, route.end.y)
        }))
    )
    const lastBlasts = $derived(placedBlasts(lastTurn, layout))

    // Marks lie on the table round the pieces' footprints, seen through the board's view.
    function onTablePoints(points: readonly Point[]): string {
        return points
            .map((point) => {
                const seen = onTable(view, point.x, point.y)
                return `${seen.x},${seen.y}`
            })
            .join(' ')
    }

    // A rounded triangle round the face a ship lies on, its tip along the ship's heading.
    function shipOutline(piece: number): Point[] | undefined {
        const ship = shipsById.get(piece)
        if (!ship) return undefined
        return roundedOutline(shipFootprint(ship, pieceSize(piece), ship.heading), SHIP_MARGIN)
    }

    function shipRing(piece: number): string | undefined {
        const outline = shipOutline(piece)
        return outline && onTablePoints(outline)
    }

    // A rounded square round a tower in the Bank, turned as its pieces stand.
    function towerRing(kind: PieceKind): string | undefined {
        const tower = layout.towers.find(
            (candidate) => candidate.color === kind.color && candidate.size === kind.size
        )
        if (!tower) return undefined
        return onTablePoints(towerMark(tower))
    }

    function starHalf(system: SystemPlacement): number {
        return Math.max(0, ...system.stars.map((star) => PYRAMID_BASE[pieceSize(star.piece)])) / 2
    }

    function systemName(system: SystemPlacement): string {
        if (system.homeworldOf === undefined) return starName(system.id)
        return system.homeworldOf === session.myPlayer?.id
            ? 'Your homeworld'
            : `${session.getPlayerName(system.homeworldOf)}'s homeworld`
    }

    // Hidden while an action plays, as the system it would blow up may be emptying; on a step
    // without one, each rides with its system's ring (the animator's riders).
    const catastrophes = $derived(
        (animator.moving ? [] : session.overpopulations).flatMap((over) => {
            const system = layout.systems.find((candidate) => candidate.id === over.systemId)
            return system ? [{ ...over, system }] : []
        })
    )

    const uid = $props.id()

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            act()
        }
    }

    // A tap on anything that cannot be chosen lets go of the chosen ship; Undo does the same from
    // the keyboard.
    function tapOff(event: MouseEvent) {
        if (
            event.target instanceof Element &&
            event.target.closest('[role="button"]:not([aria-disabled="true"])')
        ) {
            return
        }
        session.letGo()
    }

    // Kept off the rounded corners.
    const BANK_SPECKS = Array.from({ length: 70 }, (_, index) => ({
        u: 0.1 + (((index * 7919) % 997) / 997) * 0.8,
        v: 0.1 + (((index * 104729) % 991) / 991) * 0.8,
        r: 0.5 + ((index * 31) % 5) * 0.22
    }))

    const bankCorners = $derived(
        layout.bank.outline.map((point) => onTable(view, point.x, point.y))
    )
</script>

{#snippet piece(drawn: DrawnPiece)}
    <g transform={at(drawn.x, drawn.y)} data-piece={drawn.piece}>
        <g {@attach animator.part(drawn.piece, 'body')}>
            <Pyramid
                color={drawn.color}
                size={drawn.size}
                pose={drawn.pose}
                {view}
                bitmap
                below={nestedOn.get(drawn.piece)}
            />
        </g>
    </g>
{/snippet}

<div class="tap-off" role="presentation" onclick={tapOff}>
    <!-- Room above the board for a piece flying over its top: the wrapper moves the board as a
         layer of its own, and an iPhone draws that layer only as far as the boxes in it reach, so
         the map drawn past its own box there was cut off at the board's top whatever the clips
         allowed. Empty, so clipped at rest as ever (GameTable opens it while a move plays). -->
    <div
        class="flight-room"
        aria-hidden="true"
        style:width="{layout.frame.width}px"
        style:height="{FLIGHT_ROOM}px"
    ></div>
    <svg
        {@attach animator.attach}
        class="hw-board"
        class:updating={!session.choosing}
        style:--fade="{ms(200)}ms"
        viewBox="{layout.frame.x} {layout.frame.y} {layout.frame.width} {frameHeight}"
        width={layout.frame.width}
        height={frameHeight}
        role="group"
        aria-label="Homeworlds star map"
    >
        <defs>
            <radialGradient id="{uid}-glow">
                <stop offset="0" stop-color="#2a3170" stop-opacity="0.55"></stop>
                <stop offset="1" stop-color="#2a3170" stop-opacity="0"></stop>
            </radialGradient>
        </defs>

        <!-- Everything on the board, which a move holds steady as it frames the board anew. -->
        <g {@attach animator.camera}>
            <!-- The Bank's board: black, flecked with stars, a little thickness at its near edge. -->
            <g class="bank-board" {@attach animator.bank}>
                <polygon
                    points={bankCorners
                        .map((corner) => `${corner.x},${corner.y + 5 * view.rise}`)
                        .join(' ')}
                    fill="#030304"
                ></polygon>
                <polygon
                    points={bankCorners.map((corner) => `${corner.x},${corner.y}`).join(' ')}
                    fill="#0d0d12"
                    stroke="#2a2a33"
                    stroke-width="1"
                ></polygon>
                {#each BANK_SPECKS as speck, index (index)}
                    {@const point = onTable(
                        view,
                        layout.bank.x + speck.u * layout.bank.width,
                        layout.bank.y + speck.v * layout.bank.depth
                    )}
                    <ellipse
                        cx={point.x}
                        cy={point.y}
                        rx={speck.r}
                        ry={speck.r * view.tilt}
                        fill="#e9e6f5"
                        fill-opacity="0.75"
                    ></ellipse>
                {/each}
            </g>

            <!-- The last turn's catastrophes: ripples outside the ring, in the colour that blew up,
                 fading as they spread. -->
            {#each lastBlasts as blast (blast.id)}
                <g class="last-blast" style:--last={PLASTIC_INK[blast.color]}>
                    {#each blast.ripples as ripple, index (index)}
                        <polygon
                            class="ripple-{index} appear"
                            style:animation-delay="{index * 70}ms"
                            points={ringPoints(view, ripple)}
                        ></polygon>
                    {/each}
                </g>
            {/each}

            <!-- Each system ringed on the table, its name in front. -->
            <g class="systems">
                {#each layout.systems as system (system.id)}
                    <polygon
                        {@attach animator.system(system.id, 'ring')}
                        class="ring"
                        class:home={system.homeworldOf !== undefined}
                        class:open={session.choosing && session.moveTargets.has(system.id)}
                        points={ringPoints(view, system.outline)}
                        pathLength={ringDashLength(view, system.outline, RING_DASH)}
                    ></polygon>
                    {@const label = labelSpot(view, system.outline)}
                    <text
                        {@attach animator.system(system.id, 'label')}
                        class="label"
                        x={label.x}
                        y={label.y}
                        dy="4.2"
                        text-anchor="middle"
                        font-size="12">{systemName(system)}</text
                    >
                {/each}
            </g>

            <!-- The last turn's moves, each along its lane, brightening towards where it arrived; under the
                 lanes, so a lane open to the chosen ship shows over it. -->
            {#each lastRoutes as route, index (route.key)}
                <linearGradient
                    id="{uid}-route-{index}"
                    gradientUnits="userSpaceOnUse"
                    x1={route.from.x}
                    y1={route.from.y}
                    x2={route.to.x}
                    y2={route.to.y}
                >
                    <stop offset="0" stop-color={TRAVEL_INK} stop-opacity="0.12"></stop>
                    <stop offset="1" stop-color={TRAVEL_INK}></stop>
                </linearGradient>
                <path
                    class="last-route glow appear"
                    d={route.path}
                    stroke="url(#{uid}-route-{index})"
                ></path>
                <path
                    class="last-route core appear"
                    d={route.path}
                    stroke="url(#{uid}-route-{index})"
                ></path>
            {/each}

            <!-- Wormholes between connected systems, brightest where the chosen ship can go. -->
            <!-- A move carries each lane along with the rings it joins. -->
            <g class="lanes">
                {#each lanes as lane (lane.key)}
                    {@const mode = laneState(lane.from, lane.to)}
                    {@const ends = [lane.points[0], lane.points.at(-1)]}
                    <g {@attach animator.lane(lane.key)}>
                        <path d={lanePath(view, lane.points)} class="lane {mode}"></path>
                        {#if mode === 'quiet'}
                            {#each ends as end, index (index)}
                                {#if end}
                                    {@const seen = onTable(view, end.x, end.y)}
                                    <circle class="lane-end" cx={seen.x} cy={seen.y} r="3"></circle>
                                {/if}
                            {/each}
                        {/if}
                    </g>
                {/each}
            </g>

            <!-- Shadows on the table, under every piece. -->
            <g class="shadows">
                {#each pieces as drawn (drawn.piece)}
                    <g transform={at(drawn.x, drawn.y)}>
                        <polygon
                            {@attach animator.part(drawn.piece, 'shadow')}
                            points={drawPyramid(view, drawn.color, drawn.size, drawn.pose).shadow}
                            fill="#000"
                            fill-opacity={drawn.role === 'bank' ? 0.25 : 0.32}
                        ></polygon>
                    </g>
                {/each}
            </g>

            <!-- Where a piece touches down, a ripple spreading over the table; a catastrophe's flash. -->
            <g class="ripples">
                {#each animator.ripples as ripple (ripple.id)}
                    <ellipse
                        {@attach animator.ripple(ripple.id)}
                        cx={ripple.x}
                        cy={ripple.y}
                        rx="0"
                        ry="0"
                        stroke={ripple.ink}
                        opacity="0"
                    ></ellipse>
                {/each}
            </g>

            {#if animator.trail.drawn}
                <!-- Sparks thrown across the table where a travelling ship lifts off, under the pieces. -->
                <g class="sparks" {@attach animator.trail.sparksAt} opacity="0">
                    <polygon class="flash"></polygon>
                    <path class="glow"></path>
                    <path class="spark"></path>
                </g>
            {/if}

            {#if animator.nova.drawn}
                <!-- A catastrophe's heat under the system, its fireball, the glow round its
                     shockwaves and its shards, in its colour. -->
                <g class="boom" {@attach animator.nova.at} opacity="0">
                    <defs>
                        <radialGradient id="boom-glow">
                            <stop offset="0" stop-color={animator.nova.light}></stop>
                            <stop offset="0.45" stop-color={animator.nova.ink} stop-opacity="0.7"
                            ></stop>
                            <stop offset="1" stop-color={animator.nova.ink} stop-opacity="0"></stop>
                        </radialGradient>
                    </defs>
                    <path class="heat" fill="url(#boom-glow)"></path>
                    <path class="fireball" fill="url(#boom-glow)"></path>
                    <path class="shock-glow" stroke={animator.nova.ink}></path>
                    <path class="shard-glow" stroke={animator.nova.ink}></path>
                    <path class="shard" stroke={animator.nova.light}></path>
                </g>
            {/if}

            {#if animator.implosion.drawn}
                <!-- A sacrifice's rings closing on the ship over the table, and the glow flaring
                     under it as it lifts off, in its colour. -->
                <g class="sacrifice" {@attach animator.implosion.at} opacity="0">
                    <path class="glow" stroke={animator.implosion.ink}></path>
                    <path class="core" stroke={animator.implosion.light}></path>
                    <defs>
                        <radialGradient id="sacrifice-glow">
                            <stop offset="0" stop-color={animator.implosion.light}></stop>
                            <stop
                                offset="0.4"
                                stop-color={animator.implosion.ink}
                                stop-opacity="0.65"
                            ></stop>
                            <stop offset="1" stop-color={animator.implosion.ink} stop-opacity="0"
                            ></stop>
                        </radialGradient>
                    </defs>
                    <path class="flash" fill="url(#sacrifice-glow)"></path>
                </g>
            {/if}

            {#if animator.trade.drawn}
                <!-- A trade's blue spiral on the table where the ships swap. -->
                <g class="swirl" {@attach animator.trade.swirlAt} opacity="0">
                    <path class="glow"></path>
                    <path class="core"></path>
                </g>
            {/if}

            <!-- The ships the last turn left where they are, in the colour of the power used. Each pad
                 lies on the table's own colour, so the ring and ripples under it don't show through. -->
            {#each [...lastTurn.ships] as [piece, color] (piece)}
                {@const pad = shipRing(piece)}
                {#if pad}
                    <g class="last-ship appear" style:--last={PLASTIC_INK[color]}>
                        <polygon class="base" points={pad}></polygon>
                        <polygon class="tint" points={pad}></polygon>
                    </g>
                {/if}
            {/each}

            <!-- Marks on the table round the pieces that can be chosen, once a pick has landed. -->
            <g class="marks" class:waiting={animator.picking}>
                {#each [...selectable.keys()] as piece (piece)}
                    {@const ring = shipRing(piece)}
                    {#if ring}
                        <polygon
                            class="mark ship"
                            class:chosen={session.selectedShip === piece}
                            class:faded={session.selectedShip !== undefined &&
                                session.selectedShip !== piece}
                            points={ring}
                        ></polygon>
                    {/if}
                {/each}
                {#each [...session.captureTargets] as piece (piece)}
                    {@const ring = shipRing(piece)}
                    {#if ring}
                        <polygon class="mark capture" points={ring}></polygon>
                    {/if}
                {/each}
                {#each [...session.towerTargets.keys()] as key (key)}
                    {@const tower = layout.towers.find((candidate) => towerKey(candidate) === key)}
                    {#if tower}
                        {@const ring = towerRing(tower)}
                        {#if ring}
                            <polygon class="mark target" points={ring}></polygon>
                        {/if}
                    {/if}
                {/each}
            </g>

            <!-- The pieces standing still. -->
            {#each stillPieces as drawn (drawn.piece)}
                {@render piece(drawn)}
            {/each}

            <!-- How many stand in each of the Bank's towers, moving with the Bank. -->
            <g {@attach animator.bank}>
                {#each bankCounts as stack (stack.key)}
                    <g class="stack-count" transform="translate({stack.at.x} {stack.at.y})">
                        <circle r="8.5" stroke={PLASTIC_INK[stack.color]}></circle>
                        <text dy="3.85" text-anchor="middle" font-size="11">{stack.count}</text>
                    </g>
                {/each}
            </g>

            <!-- How many stand in each stack of stars the top-down view hides: each moves with its
                 stack's lead star, and steps aside while an action plays, on the step's timeline. -->
            {#each stackCounts as stack (stack.key)}
                <g class="stack-rider" {@attach animator.stackCount(stack.lead)}>
                    <g class="stack-count" transform="translate({stack.at.x} {stack.at.y})">
                        <circle r="8.5" stroke={PLASTIC_INK[stack.color]}></circle>
                        <text dy="3.85" text-anchor="middle" font-size="11">{stack.count}</text>
                    </g>
                </g>
            {/each}

            {#if animator.capture.net}
                <!-- A capture's laser net, a lattice sphere round the ship: its far side here, behind
                     the ship in flight. -->
                <g class="net" {@attach animator.capture.netAt('back')} opacity="0">
                    <circle data-part="glow"></circle>
                    {#each [0, 1, 2, 3, 4, 5] as index (index)}
                        <path data-part="line"></path>
                    {/each}
                </g>
            {/if}
            {#if animator.capture.beam}
                <!-- A capture's beam over the pieces, a soft glow round a bright core. -->
                <g class="beam" {@attach animator.capture.beamAt} opacity="0">
                    <path stroke="#ff4a3d" stroke-width="10" stroke-opacity="0.35"></path>
                    <path stroke="#ffd0c8" stroke-width="2.4"></path>
                </g>
            {/if}

            {#if animator.wireframe.drawn}
                <!-- A ship built: its green wireframe where it lands. -->
                <g class="build" {@attach animator.wireframe.at} opacity="0">
                    <path class="wire-glow"></path>
                    <path class="wire"></path>
                </g>
            {/if}
            {#if animator.trade.drawn}
                <!-- A trade's blue tether between the swapping ships. -->
                <g class="tether" {@attach animator.trade.tetherAt} style:--shown="0">
                    <path class="glow"></path>
                    <path class="core"></path>
                    <path class="current" stroke-dasharray="6 8"></path>
                </g>
            {/if}
            {#if animator.nova.drawn}
                <!-- A catastrophe's flash over its pieces as it goes off. -->
                <g class="boom" {@attach animator.nova.frontAt} opacity="0">
                    <defs>
                        <radialGradient id="boom-flash">
                            <stop offset="0" stop-color="#fff"></stop>
                            <stop offset="0.5" stop-color={animator.nova.light} stop-opacity="0.6"
                            ></stop>
                            <stop offset="1" stop-color={animator.nova.ink} stop-opacity="0"></stop>
                        </radialGradient>
                    </defs>
                    <path class="flash" fill="url(#boom-flash)"></path>
                </g>
            {/if}
            {#if animator.implosion.drawn}
                <!-- A sacrifice's sphere of light closing on the ship, and the motes thrown up out
                     of it, behind it as it flies off. -->
                <g class="sacrifice" {@attach animator.implosion.frontAt} opacity="0">
                    <path
                        class="front-glow"
                        stroke={animator.implosion.ink}
                        fill={animator.implosion.ink}
                    ></path>
                    <path class="front-core" fill={animator.implosion.light}></path>
                </g>
            {/if}
            {#if animator.trail.drawn}
                <!-- A travelling ship's yellow comet's tail. -->
                <g class="trail" {@attach animator.trail.at} style:--shown="0">
                    <polygon class="glow"></polygon>
                    <polygon class="core"></polygon>
                </g>
            {/if}

            <!-- The pieces in flight. -->
            {#each flyingPieces as drawn (drawn.piece)}
                {@render piece(drawn)}
            {/each}

            {#if animator.trade.drawn}
                <!-- The orbs at the swapping ships' tips the tether is tied to, over the ships. -->
                <g class="tether" {@attach animator.trade.tetherFrontAt} style:--shown="0">
                    <path class="orb-glow"></path>
                    <path class="orb"></path>
                </g>
            {/if}
            {#if animator.capture.net}
                <!-- The near side of a capture's net, over the ship. -->
                <g class="net near" {@attach animator.capture.netAt('front')} opacity="0">
                    {#each [0, 1, 2, 3, 4, 5] as index (index)}
                        <path data-part="line"></path>
                    {/each}
                    <circle data-part="rim"></circle>
                </g>
            {/if}

            <!-- Hit areas over the pieces, nearest last so it takes the overlap. -->
            <g class="hits">
                {#each layout.systems as system (system.id)}
                    {#if session.moveTargets.has(system.id)}
                        <polygon
                            class="hit"
                            points={ringPoints(view, system.outline)}
                            role="button"
                            tabindex="0"
                            aria-label="Move to system {system.id}"
                            onclick={() => session.moveTo(system.id)}
                            onkeydown={(event) => onKey(event, () => session.moveTo(system.id))}
                        ></polygon>
                    {/if}
                {/each}
                {#each pieces as drawn (drawn.piece)}
                    {#if drawn.role === 'ship' && (selectable.has(drawn.piece) || session.captureTargets.has(drawn.piece))}
                        {@const capture = session.captureTargets.has(drawn.piece)}
                        <g transform={at(drawn.x, drawn.y)}>
                            <polygon
                                class="hit"
                                points={drawPyramid(view, drawn.color, drawn.size, drawn.pose)
                                    .outline}
                                role="button"
                                tabindex="0"
                                aria-label="{capture ? 'Capture' : 'Ship'} {SIZE_NAME[
                                    drawn.size
                                ]} {drawn.color}{drawn.ownerId === session.homeId ? '' : ' enemy'}"
                                onclick={() =>
                                    capture
                                        ? session.capture(drawn.piece)
                                        : session.selectShip(drawn.piece)}
                                onkeydown={(event) =>
                                    onKey(event, () =>
                                        capture
                                            ? session.capture(drawn.piece)
                                            : session.selectShip(drawn.piece)
                                    )}
                            ></polygon>
                        </g>
                    {/if}
                {/each}
                {#each towerHits as hit (towerKey(hit.tower))}
                    <polygon
                        class="hit"
                        points={hit.points}
                        role="button"
                        tabindex="0"
                        aria-label="Bank {SIZE_NAME[hit.tower.size]} {hit.tower.color}"
                        onclick={() => session.tapTower(hit.tower)}
                        onkeydown={(event) => onKey(event, () => session.tapTower(hit.tower))}
                    ></polygon>
                {/each}
            </g>

            <!-- Overpopulated systems the player may blow up. -->
            {#each catastrophes as over (`${over.systemId}-${over.color}`)}
                {@const index = catastrophes
                    .filter((other) => other.systemId === over.systemId)
                    .indexOf(over)}
                {@const centre = onTable(
                    view,
                    over.system.x - starHalf(over.system) - 22,
                    over.system.y
                )}
                <g {@attach animator.rider(over.systemId)}>
                    <g
                        class="catastrophe"
                        transform="translate({centre.x} {centre.y - 30 * view.rise - index * 32})"
                        role="button"
                        tabindex="0"
                        aria-label="Blow up {over.color} in system {over.systemId}"
                        onclick={() => session.declareCatastrophe(over.systemId, over.color)}
                        onkeydown={(event) =>
                            onKey(event, () =>
                                session.declareCatastrophe(over.systemId, over.color)
                            )}
                    >
                        <circle
                            r="14"
                            fill="#101018"
                            stroke={PLASTIC_INK[over.color]}
                            stroke-width="3"
                        ></circle>
                        <path
                            d="M0 -9 L2.6 -3 L9 -3.5 L4 1 L6.5 7.5 L0 4 L-6.5 7.5 L-4 1 L-9 -3.5 L-2.6 -3 Z"
                            fill={PLASTIC_INK[over.color]}
                        ></path>
                    </g>
                </g>
            {/each}
        </g>
    </svg>
</div>

<style>
    /* Fades last 0.16 s: 0.2 s at the table's tempo (animators/tempo.ts). */
    .tap-off {
        display: contents;
    }

    .hw-board {
        overflow: visible;
    }

    .flight-room {
        position: absolute;
        bottom: 100%;
        left: 0;
        pointer-events: none;
    }

    .ring {
        fill: rgb(120 140 255 / 0.05);
        stroke: rgb(170 185 255 / 0.32);
        stroke-width: 1.2;
        transition: stroke var(--fade);
    }

    .ring.home {
        stroke: rgb(236 230 211 / 0.5);
        stroke-width: 1.6;
    }

    /* A system the chosen ship can move to: its ring dashed, as every destination is. */
    .ring.open {
        stroke: var(--hw-mark);
        stroke-width: 2.4;
        stroke-dasharray: 7 5;
    }

    .label {
        fill: var(--hw-table-ink);
        fill-opacity: 0.8;
        letter-spacing: 1.2px;
        text-transform: uppercase;
        font-weight: 600;
        pointer-events: none;
    }

    .stack-count {
        pointer-events: none;
    }

    .beam path {
        fill: none;
        stroke-linecap: round;
        pointer-events: none;
    }

    .net,
    .trail,
    .build {
        pointer-events: none;
    }

    .build .wire-glow {
        fill: none;
        stroke: #36d45e;
        stroke-width: 6;
        stroke-opacity: 0.3;
        stroke-linecap: round;
    }

    .build .wire {
        fill: none;
        stroke: #b8ffc6;
        stroke-width: 1.6;
        stroke-linecap: round;
    }

    .sparks {
        pointer-events: none;
    }

    .sparks .flash {
        fill: #ffe680;
    }

    .sparks .glow {
        fill: none;
        stroke: #ffd52a;
        stroke-width: 6;
        stroke-opacity: 0.4;
        stroke-linecap: round;
    }

    .sparks .spark {
        fill: none;
        stroke: #fff6c8;
        stroke-width: 2.2;
        stroke-linecap: round;
    }

    .sacrifice,
    .boom {
        pointer-events: none;
    }

    .boom path {
        stroke-linecap: round;
    }

    .boom .shock-glow {
        fill: none;
        stroke-width: 14;
    }

    .boom .shard-glow {
        fill: none;
        stroke-width: 8;
        stroke-opacity: 0.45;
    }

    .boom .shard {
        fill: none;
        stroke-width: 2.6;
    }

    .sacrifice .glow {
        fill: none;
        stroke-width: 7;
        stroke-opacity: 0.5;
    }

    .sacrifice .core {
        fill: none;
        stroke-width: 1.8;
    }

    .sacrifice .front-glow {
        stroke-width: 6;
        stroke-opacity: 0.35;
        fill-opacity: 0.35;
        stroke-linejoin: round;
    }

    .swirl,
    .tether {
        pointer-events: none;
    }

    .swirl path,
    .tether path {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .swirl .glow {
        stroke: #3d8bff;
        stroke-width: 7;
        stroke-opacity: 0.35;
    }

    .swirl .core {
        stroke: #cfe2ff;
        stroke-width: 1.8;
    }

    /* The tether and trail fade by --shown on each path's own opacity (the animator writes it),
       never as a group, which would be drawn offscreen at the size of the whole effect. */
    .tether .glow {
        stroke: #3d8bff;
        stroke-width: 12;
        stroke-opacity: calc(0.22 * var(--shown));
    }

    .tether .core {
        stroke: #6aa8ff;
        stroke-width: 2.4;
        stroke-opacity: calc(0.6 * var(--shown));
    }

    .tether .current {
        stroke: #e2eeff;
        stroke-width: 2.4;
        stroke-opacity: var(--shown);
    }

    .tether .orb-glow {
        fill: #3d8bff;
        fill-opacity: calc(0.35 * var(--shown));
        stroke: none;
    }

    .tether .orb {
        fill: #eef5ff;
        fill-opacity: var(--shown);
        stroke: none;
    }

    .trail .glow {
        fill: #ffd52a;
        fill-opacity: calc(0.4 * var(--shown));
    }

    .trail .core {
        fill: #fff1a8;
        fill-opacity: calc(0.9 * var(--shown));
    }

    .net circle,
    .net path {
        fill: none;
    }

    .net [data-part='glow'] {
        stroke: #ff4a3d;
        stroke-width: 7;
        stroke-opacity: 0.3;
    }

    .net path {
        stroke: #ff8a7f;
        stroke-width: 1.2;
        stroke-opacity: 0.5;
    }

    .net.near path {
        stroke-width: 1.4;
        stroke-opacity: 0.95;
    }

    .net [data-part='rim'] {
        stroke: #ffc4bc;
        stroke-width: 2;
    }

    .ripples ellipse {
        fill: none;
        stroke-width: 1.6;
        pointer-events: none;
    }

    .stack-count circle {
        fill: #101018;
        fill-opacity: 0.92;
        stroke-width: 1.6;
    }

    .stack-count text {
        fill: #f4f1e6;
        font-weight: 700;
    }

    .lane {
        fill: none;
        stroke-linecap: round;
        transition:
            stroke var(--fade),
            stroke-opacity var(--fade);
    }

    /* A fine thread, a dot where it leaves each ring, so a system's lanes can be counted. */
    .lane.quiet {
        stroke: #b8c4ff;
        stroke-opacity: 0.22;
        stroke-width: 1.4;
    }

    .lane-end {
        fill: #b8c4ff;
        fill-opacity: 0.45;
    }

    .lane.open {
        stroke: var(--hw-mark);
        stroke-opacity: 0.85;
        stroke-width: 3;
    }

    /* Once a choice is made, every mark of the choices goes at once, not over the move. */
    .updating .mark {
        opacity: 0;
        transition: none;
    }

    .updating .ring,
    .updating .lane {
        transition: stroke-opacity var(--fade);
    }

    .updating .hit:focus-visible {
        stroke: none;
    }

    /* Drawn for the table at rest: while a pick flies the Bank and map are still on their way. */
    .marks.waiting {
        visibility: hidden;
    }

    .mark {
        fill: none;
        stroke-width: 2.4;
        transition: opacity var(--fade);
    }

    .mark.target {
        stroke: var(--hw-mark);
        stroke-dasharray: 7 5;
        paint-order: stroke;
    }

    .mark.ship {
        stroke: var(--hw-mark);
        stroke-opacity: 0.75;
    }

    .mark.ship.chosen {
        stroke-width: 3.4;
        stroke-opacity: 1;
    }

    .mark.capture {
        stroke: #ff5a4a;
        stroke-dasharray: 6 4;
    }

    .faded {
        opacity: 0.4;
    }

    .last-ship,
    .last-blast,
    .last-route {
        pointer-events: none;
    }

    .last-ship polygon {
        stroke-linejoin: round;
        stroke-width: 3;
    }

    .last-ship .base {
        fill: var(--hw-table);
        fill-opacity: 0.8;
        stroke: var(--hw-table);
        stroke-opacity: 0.8;
    }

    .last-ship .tint {
        fill: var(--last);
        fill-opacity: 0.4;
        stroke: var(--last);
        stroke-opacity: 0.45;
    }

    .last-blast polygon {
        fill: none;
        stroke: var(--last);
        stroke-linejoin: round;
    }

    .last-blast .ripple-0 {
        stroke-width: 2;
        stroke-opacity: 0.75;
    }

    .last-blast .ripple-1 {
        stroke-width: 1.6;
        stroke-opacity: 0.45;
    }

    .last-blast .ripple-2 {
        stroke-width: 1.2;
        stroke-opacity: 0.2;
    }

    .last-route {
        fill: none;
        stroke-linecap: round;
    }

    .last-route.glow {
        stroke-width: 8;
        stroke-opacity: 0.3;
    }

    .last-route.core {
        stroke-width: 2.4;
    }

    @media (prefers-reduced-motion: no-preference) {
        .appear {
            animation: appear 0.28s ease-out both;
        }
    }

    @keyframes appear {
        from {
            opacity: 0;
        }
    }

    .hit {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .hit:focus-visible {
        stroke: var(--hw-mark);
        stroke-width: 2;
    }

    .catastrophe {
        cursor: pointer;
        outline: none;
    }
</style>
