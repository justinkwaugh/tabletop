<script lang="ts">
    import { sameCoordinates, type AxialCoordinates } from '@tabletop/common'
    import { birdColor, flightTargets, pointKey } from '@tabletop/volo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { includesCoords, type Destination } from '$lib/model/session.svelte.js'
    import { DISC_RADIUS, holeOutline, skyOutline } from '$lib/board/geometry.js'
    import {
        boardLines,
        boardTriangles,
        shadedOutline,
        shadedTriangles
    } from '$lib/board/boardLines.js'
    import Piece from './Piece.svelte'
    import { restingHeading } from '$lib/board/headings.js'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { pieceHeight, pieceLook } from '$lib/board/pieces.js'
    import { closedPath, convexHull, ringPoints } from '$lib/board/pieceOutline.js'

    const session = getGameSession()
    const animator = new BoardAnimator(session)
    const prefix = 'volo-board'

    const view = $derived(session.view)
    const frame = $derived(view.frame())
    const sky = $derived(`${view.path(skyOutline())} ${view.path(holeOutline())}`)
    const hole = $derived(view.path(holeOutline()))
    const lines = $derived(boardLines(view))
    const shaded = $derived(
        shadedTriangles()
            .map((corners) => view.path(corners))
            .join(' ')
    )
    const shadedEdge = $derived(view.path(shadedOutline()))

    // Each region to choose from, tinted in its own colour: its triangles and a patch round
    // every point, so a region of a single point shows too. All of it is one path, every part
    // wound the same way, so where parts overlap they fill once and the tint needs no faded
    // group (a group the size of a region costs a phone a layer of the board's size).
    const REGION_TINTS = ['#e8504f', '#3fae4a', '#8a5ce0', '#e09a00', '#1fa3c9', '#d64fa5']
    const regionTints = $derived.by(() => {
        if (session.regionAreas.length === 0) return []
        const triangles = boardTriangles()
        // The view keeps every triangle's winding, so the first tells which way the patches go.
        const [first] = triangles
        const clockwise =
            first === undefined || isClockwise(first.corners.map((corner) => view.center(corner)))
        const rx = radius * 1.15
        const ry = rx * view.tilt
        const sweep = clockwise ? 1 : 0
        const patch = ({ x, y }: { x: number; y: number }) =>
            `M ${x - rx} ${y} A ${rx} ${ry} 0 1 ${sweep} ${x + rx} ${y} ` +
            `A ${rx} ${ry} 0 1 ${sweep} ${x - rx} ${y} Z`
        return session.regionAreas.map((area, index) => {
            const inside = (coords: AxialCoordinates) => includesCoords(area.points, coords)
            const shapes = triangles
                .filter((triangle) => triangle.corners.every(inside))
                .map((triangle) => view.path(triangle.corners))
            const patches = area.points.map((coords) => patch(view.center(coords)))
            return {
                color: REGION_TINTS[index % REGION_TINTS.length],
                path: [...shapes, ...patches].join(' ')
            }
        })
    })

    // Whether points run clockwise on screen (y down).
    function isClockwise(points: { x: number; y: number }[]): boolean {
        let sum = 0
        points.forEach((point, index) => {
            const next = points[(index + 1) % points.length]
            sum += point.x * next.y - next.x * point.y
        })
        return sum > 0
    }

    // Back to front, so a nearer piece covers the one behind it; a bird in the air over the
    // board is drawn above them all.
    const birds = $derived(animator.birds.toSorted((a, b) => a.depth - b.depth))

    const discs = $derived(session.discs)
    // Which way each pebble points on screen, turned with the board.
    function headingOf(bird: { heading: number }): number {
        return view.turned ? (bird.heading + 3) % 6 : bird.heading
    }
    // A held line points the way it would fly; a bird to be added rests.
    function previewHeading(coords: AxialCoordinates): number {
        const heading = hoveredDestination?.flight.direction ?? restingHeading(coords)
        return view.turned ? (heading + 3) % 6 : heading
    }

    const radius = DISC_RADIUS
    // A held line's destination spot lies on its pieces' tops.
    const faceY = $derived(-view.height(pieceHeight(discs)))

    // Rings lie on the board RING_GAP out from a piece's foot, under the pieces.
    const RING_GAP = 3
    // Which bird has the keyboard's focus, for its ring.
    let focusedBird: number | undefined = $state()

    // A piece's ring on the board, round its base centre.
    function ringOf(bird: { heading: number }) {
        return ringPoints(!discs, RING_GAP, headingOf(bird), view.tilt)
    }

    // The held line's loop: round every held piece's ring at once.
    const heldBirds = $derived(birds.filter((bird) => roleOf(bird.coords) === 'held'))
    const heldLoop = $derived.by(() => {
        if (heldBirds.length === 0) return undefined
        const points = heldBirds.flatMap((bird) => {
            const center = view.center(bird.coords)
            return ringOf(bird).map((point) => ({ x: point.x + center.x, y: point.y + center.y }))
        })
        return closedPath(convexHull(points))
    })
    const heldFocused = $derived(heldBirds.some((bird) => bird.id === focusedBird))
    const LABEL_SIZE = 18

    // What a hover shows before a tap: the held line at a destination, or a bird to be added.
    let hoveredDestination: Destination | undefined = $state.raw()
    let hoveredPlacement: AxialCoordinates | undefined = $state.raw()
    let hoveredRegion: number | undefined = $state()

    const preview = $derived.by(() => {
        // A move playing shows nothing new until it lands.
        if (session.moving) return []
        if (hoveredDestination && session.destinations.includes(hoveredDestination)) {
            return flightTargets(hoveredDestination.flight)
        }
        if (hoveredPlacement && includesCoords(session.placements, hoveredPlacement)) {
            return [hoveredPlacement]
        }
        return []
    })

    type Role = 'held' | 'extension' | 'flyable' | 'region'

    function roleOf(coords: AxialCoordinates): Role | undefined {
        if (session.canKeep) {
            return session.regions.some((region) => includesCoords(region, coords))
                ? 'region'
                : undefined
        }
        if (includesCoords(session.heldLine, coords)) return 'held'
        if (includesCoords(session.extensions, coords)) return 'extension'
        // While a line is held, a tap on another bird a flight can start from holds that one.
        if (includesCoords(session.flyable, coords)) return 'flyable'
        return undefined
    }

    function regionOf(coords: AxialCoordinates): number {
        return session.regions.findIndex((region) => includesCoords(region, coords))
    }

    function describe(coords: AxialCoordinates, id: number): string {
        const name = session.notation.name(coords)
        const role = roleOf(coords)
        const color = birdColor(id).toLowerCase()
        if (role === 'region') return `keep the region with ${name}`
        if (role === 'held') return `let go of ${name}`
        if (role === 'extension') return `hold the line to ${name}`
        if (role === 'flyable') return `hold ${name}`
        return `${color} bird on ${name}`
    }

    // A tap on nothing you can choose lets go of what is held.
    function onBoardClick(event: MouseEvent) {
        if (!(event.target instanceof Element)) return
        if (event.target.closest('[role="button"]:not([aria-disabled="true"])')) return
        session.letGo()
    }

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            act()
        }
    }

    // A tap fires pointer enter and leave round its click; only a hovering pointer previews.
    function hoverable(event: PointerEvent): boolean {
        return event.pointerType !== 'touch'
    }
</script>

<!-- Tapping off the choices is a shortcut for pointers; Undo lets go from the keyboard. -->
<div class="tap-off" role="presentation" onclick={onBoardClick}>
    <svg
        {@attach animator.attach}
        {@attach animator.preload}
        class="volo-board"
        viewBox={frame.viewBox}
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="Volo board"
    >
        <defs>
            <clipPath id="{prefix}-sky"><path d={sky} clip-rule="evenodd"></path></clipPath>
        </defs>
        <path d={sky} class="sky" fill-rule="evenodd"></path>
        <path d={shaded} class="band"></path>

        {#each regionTints as tint, index (index)}
            <path
                {@attach animator.mark('fill')}
                d={tint.path}
                class="region"
                clip-path="url(#{prefix}-sky)"
                class:dim={hoveredRegion !== undefined && hoveredRegion !== index}
                style:--tint={tint.color}
            ></path>
        {/each}

        <g class="lines">
            {#each lines as line, index (index)}
                <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y}></line>
            {/each}
        </g>
        <path d={shadedEdge} class="edge"></path>
        <path d={view.path(skyOutline())} class="edge"></path>
        <path d={hole} class="edge"></path>

        {#if session.showCoordinates}
            {#each session.notation.labels as label (label.key)}
                <text
                    x={label.at.x}
                    y={label.at.y}
                    dy={LABEL_SIZE * 0.35}
                    font-size={LABEL_SIZE}
                    class="coordinate-label">{label.text}</text
                >
            {/each}
        {/if}

        {#each session.placements as coords (pointKey(coords))}
            {@const center = view.center(coords)}
            <ellipse
                cx={center.x}
                cy={center.y}
                rx={radius}
                ry={radius * view.tilt}
                class="vacant"
                role="button"
                tabindex="0"
                aria-label="add a bird at {session.notation.name(coords)}"
                onclick={() => session.choosePoint(coords)}
                onkeydown={(event) => onKey(event, () => session.choosePoint(coords))}
                onpointerenter={(event) => {
                    if (hoverable(event)) hoveredPlacement = coords
                }}
                onpointerleave={() => (hoveredPlacement = undefined)}
            ></ellipse>
        {/each}

        <!-- Every piece's shadow under all the pieces, so one never falls across a neighbour. -->
        {#each birds as bird (bird.id)}
            {@const center = view.center(bird.coords)}
            {@const shadowLook = pieceLook(discs, view, 'shadow', headingOf(bird))}
            <g transform="translate({center.x} {center.y})" class="piece-shadow">
                <g {@attach animator.part(bird.id, 'shadow')}>
                    <image
                        href={shadowLook.url}
                        x={shadowLook.x}
                        y={shadowLook.y}
                        width={shadowLook.width}
                        height={shadowLook.height}
                        class="rest"
                    ></image>
                    <image class="turning" style="display: none"></image>
                </g>
            </g>
        {/each}

        <!-- Rings on the board round each piece's foot, under the pieces; one loop round the
        whole held line. -->
        {#if heldLoop}
            <g {@attach animator.mark()} class="ring role-held" class:focus={heldFocused}>
                {#each ['under', 'over'] as layer (layer)}
                    <path d={heldLoop} class={layer}></path>
                {/each}
            </g>
        {/if}
        {#each birds as bird (bird.id)}
            {@const role = roleOf(bird.coords)}
            {#if role && role !== 'held'}
                {@const center = view.center(bird.coords)}
                {@const region = role === 'region' ? regionOf(bird.coords) : -1}
                {@const outline = closedPath(ringOf(bird))}
                <g
                    {@attach animator.mark()}
                    transform="translate({center.x} {center.y})"
                    class="ring role-{role}"
                    class:focus={focusedBird === bird.id}
                    style:--tint={region >= 0 ? regionTints[region]?.color : undefined}
                    class:dim={(role === 'region' &&
                        hoveredRegion !== undefined &&
                        hoveredRegion !== region) ||
                        (role === 'flyable' && session.heldLine.length > 0)}
                >
                    {#each ['under', 'over'] as layer (layer)}
                        <path d={outline} class={layer}></path>
                    {/each}
                </g>
            {/if}
        {/each}

        {#each birds as bird (bird.id)}
            {@const center = view.center(bird.coords)}
            {@const role = roleOf(bird.coords)}
            {@const region = role === 'region' ? regionOf(bird.coords) : -1}
            <g
                transform="translate({center.x} {center.y})"
                class="bird"
                class:clickable={role !== undefined}
                role="button"
                tabindex={role !== undefined ? 0 : -1}
                aria-disabled={role === undefined}
                aria-label={describe(bird.coords, bird.id)}
                onclick={() => role !== undefined && session.choosePoint(bird.coords)}
                onkeydown={(event) =>
                    role !== undefined && onKey(event, () => session.choosePoint(bird.coords))}
                onpointerenter={(event) => {
                    if (role === 'region' && hoverable(event)) hoveredRegion = region
                }}
                onpointerleave={() => (hoveredRegion = undefined)}
                onfocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) focusedBird = bird.id
                }}
                onblur={() => (focusedBird = undefined)}
            >
                <g {@attach animator.part(bird.id, 'ground')}>
                    <g {@attach animator.part(bird.id, 'body')}>
                        <g {@attach animator.part(bird.id, 'turn')}>
                            <Piece
                                color={bird.color}
                                {view}
                                {discs}
                                heading={headingOf(bird)}
                                shadow={false}
                                turnable
                            />
                        </g>
                    </g>
                </g>
            </g>
        {/each}

        <!-- The held line as it would land, under the pointer's destination or placement. -->
        {#each preview as coords (pointKey(coords))}
            {@const center = view.center(coords)}
            {@const color = session.myColor}
            {#if color}
                <g
                    {@attach animator.mark()}
                    transform="translate({center.x} {center.y})"
                    class="preview"
                >
                    <Piece {color} {view} {discs} heading={previewHeading(coords)} />
                </g>
            {/if}
        {/each}

        {#each session.destinations as destination (pointKey(destination.mark))}
            {@const center = view.center(destination.mark)}
            {@const isHeld = sameCoordinates(
                destination.mark,
                hoveredDestination?.mark ?? { q: 99, r: 99 }
            )}
            <g
                transform="translate({center.x} {center.y})"
                class="destination"
                role="button"
                tabindex="0"
                aria-label="fly to {session.notation.name(destination.mark)}"
                onclick={() => session.choosePoint(destination.mark)}
                onkeydown={(event) => onKey(event, () => session.choosePoint(destination.mark))}
                onpointerenter={(event) => {
                    if (hoverable(event)) hoveredDestination = destination
                }}
                onpointerleave={() => (hoveredDestination = undefined)}
                onfocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible'))
                        hoveredDestination = destination
                }}
                onblur={() => (hoveredDestination = undefined)}
            >
                <ellipse rx={radius} ry={radius * view.tilt} class="hit"></ellipse>
                <ellipse
                    {@attach animator.mark()}
                    cy={isHeld ? faceY : 0}
                    rx={radius * 0.24}
                    ry={radius * 0.24 * view.tilt}
                    class="spot"
                ></ellipse>
            </g>
        {/each}
    </svg>
</div>

<style>
    .volo-board {
        overflow: visible;
        user-select: none;
    }

    .sky {
        fill: var(--volo-play);
    }

    .band {
        fill: var(--volo-band);
    }

    .region {
        fill: var(--tint);
        fill-opacity: 0.28;
        pointer-events: none;
    }

    .region.dim {
        fill-opacity: 0.1;
    }

    .lines line {
        stroke: var(--volo-line);
        stroke-width: 1.9;
    }

    .edge {
        fill: none;
        stroke: var(--volo-line);
        stroke-width: 3.6;
        stroke-linejoin: round;
    }

    .vacant {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .coordinate-label {
        fill: var(--volo-label);
        font-weight: 600;
        letter-spacing: 0.6px;
        text-anchor: middle;
        pointer-events: none;
    }

    .tap-off {
        display: contents;
    }

    .bird {
        outline: none;
    }

    .piece-shadow {
        pointer-events: none;
    }

    .bird.clickable {
        cursor: pointer;
    }

    .bird:not(.clickable) {
        pointer-events: none;
    }

    .ring.focus .over,
    .destination:focus-visible .spot {
        stroke: #ffffff;
    }

    .ring {
        pointer-events: none;
    }

    .ring.dim {
        opacity: 0.4;
    }

    /* Two-tone, a dark band under a bright core, so a ring reads on either colour. */
    .ring path {
        fill: none;
        stroke-linejoin: round;
    }

    .ring .under {
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 4.6;
    }

    .ring .over {
        stroke: var(--volo-mark);
        stroke-width: 2.4;
    }

    .ring.role-held .under {
        stroke-width: 5.6;
    }

    .ring.role-held .over {
        stroke-width: 3.4;
    }

    /* Birds that lengthen the held line: dashed, each dash outlined. */
    .ring.role-extension .over {
        stroke-width: 3.2;
        stroke-dasharray: 6 4;
    }

    .ring.role-extension .under {
        stroke: #000;
        stroke-width: 5.6;
        stroke-dasharray: 2.4 7.6;
        stroke-dashoffset: -1.8;
        stroke-linecap: square;
    }

    .ring.role-region .over {
        stroke: var(--tint);
        stroke-width: 3;
    }

    .ring.role-region .under {
        stroke-width: 5.4;
    }

    .preview {
        opacity: 0.55;
        pointer-events: none;
    }

    .destination {
        cursor: pointer;
        outline: none;
    }

    .destination .hit {
        fill: transparent;
    }

    .spot {
        fill: var(--volo-mark);
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 1.6;
        pointer-events: none;
    }
</style>
