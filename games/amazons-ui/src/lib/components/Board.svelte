<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Color } from '@tabletop/common'
    import {
        AMAZON_COUNT,
        SIDE,
        amazonColor,
        facingAlong,
        squareName,
        type AmazonId,
        type Region,
        type Amazon,
        type Arrow,
        type Square
    } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        boardView,
        CELL,
        LABEL_SIZE,
        pathOf,
        round,
        BOARD_DEPTH,
        WALL_HEIGHT
    } from '$lib/board/view.js'
    import {
        amazonHeading,
        amazonLook,
        amazonShadowLook,
        arrowLook,
        boardTopLook,
        wallShadeLook,
        FLYING_ARROW,
        craterLookAt,
        headingOf
    } from '$lib/board/looks.js'
    import { CRATER_LOOKS } from '$lib/board/craterLooks.js'
    import { arrowSink, craters } from '$lib/board/craters.js'
    import { edgesOf, squaresPath } from '$lib/board/marks.js'
    import { archeryTargets, laurels, medallions, type Layer } from '$lib/board/ornaments.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEET } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { arrowKey, BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { lastTurn } from '$lib/history/lastTurn.js'
    import LookImage from './LookImage.svelte'

    const session = getGameSession()
    const animator = new BoardAnimator(session)

    const view = $derived(boardView(session.flatBoard, session.quarterTurns))
    const topUrl = $derived(LOOK_URLS[boardTopLook(view)])
    const shadeUrl = $derived(LOOK_URLS[wallShadeLook(view)])
    const wallUrl = LOOK_URLS['board-wall']
    const faceUrl = LOOK_URLS['board-face']
    const shadowUrl = LOOK_URLS['board-shadow']
    // The board on show, the near wall that stands in front of its pieces included, then the
    // pieces, then the pictures of the other views at low priority.
    const boardUrls = $derived(view.flat ? [topUrl, shadeUrl] : [topUrl, shadeUrl, wallUrl])
    const loadLooks: Attachment = () => {
        void Promise.all([...boardUrls, LOOK_SHEET.url].map((url) => decodeImage(url))).then(() =>
            Promise.all(
                [
                    faceUrl,
                    shadowUrl,
                    ...Object.values(LOOK_URLS),
                    ...Object.values(CRATER_LOOKS).map((looks) => looks.sheet.url)
                ].map((url) => decodeImage(url, 'low'))
            )
        )
    }
    const boardReady = $derived(boardUrls.every(isDecoded))
    const crater = $derived(craters(session.redDust))
    const sink = $derived(arrowSink(view))

    // The shadow's picture is the board's plan with room round it, lying on the table under the
    // plinth.
    const shadowBox = $derived.by(() => {
        const room = 1.2 * CELL
        return {
            x: view.plan.x - room,
            y: view.plan.y - room * view.tilt + (view.flat ? 0 : view.lift(BOARD_DEPTH)),
            width: view.plan.width + 2 * room,
            height: view.plan.height + 2 * room * view.tilt
        }
    })

    // Every piece, far ones first so nearer ones stand in front; amazons on the move come last.
    type Piece = { kind: 'amazon'; amazon: Amazon } | { kind: 'arrow'; arrow: Arrow }
    const pieces: (Piece & { depth: number })[] = $derived(
        [
            ...animator.amazons
                .filter((amazon) => !animator.moving.has(amazon.id))
                .map((amazon) => ({
                    kind: 'amazon' as const,
                    amazon,
                    depth: view.depthOf(amazon.square)
                })),
            ...animator.arrows.map((arrow) => ({
                kind: 'arrow' as const,
                arrow,
                depth: view.depthOf(arrow.square)
            }))
        ].toSorted((a, b) => a.depth - b.depth)
    )
    const moving = $derived(animator.amazons.filter((amazon) => animator.moving.has(amazon.id)))

    const territory = $derived(session.gameState.board.regions())
    // Each amazon's region, once the board has split: while every amazon shares one, the badges
    // would all say the same.
    const roomRegions: ReadonlyMap<AmazonId, Region> = $derived(
        territory.some((region) => region.amazonIds.length === AMAZON_COUNT)
            ? new Map()
            : new Map(territory.flatMap((region) => region.amazonIds.map((id) => [id, region])))
    )
    // Each sealed square's wash keeps to its own stone, stroke and all, clear of the joints, the
    // wall and the craters beside it.
    const sealedPaths = $derived({
        white: squaresPath(
            view,
            territory.filter((region) => region.owner === Color.White).flatMap((r) => r.empty),
            0.04
        ),
        black: squaresPath(
            view,
            territory.filter((region) => region.owner === Color.Black).flatMap((r) => r.empty),
            0.04
        )
    })

    const recent = $derived(lastTurn(session.actions.slice(0, session.gameState.actionCount)))
    // Where the amazon left is dashed; where she landed and where her arrow struck are solid.
    const RECENT_INSET = 0.04
    const recentLanded = $derived(
        squaresPath(view, recent.to === undefined ? [] : [recent.to], RECENT_INSET)
    )
    const recentArrow = $derived(
        squaresPath(view, recent.arrow === undefined ? [] : [recent.arrow], RECENT_INSET)
    )

    const movableSquares = $derived(session.movable.map((amazon) => amazon.square))
    const chosenSquare = $derived(session.chosen?.square)

    let hovered: Square | undefined = $state()
    const hoveredDestination = $derived(
        hovered !== undefined && session.destinations.has(hovered) && !session.updatingVisibleState
            ? hovered
            : undefined
    )
    const hoveredTarget = $derived(
        hovered !== undefined && session.targets.has(hovered) && !session.updatingVisibleState
            ? hovered
            : undefined
    )

    const clickable = $derived(
        new Set<Square>([...movableSquares, ...session.destinations, ...session.targets])
    )

    function labelOf(square: Square): string {
        const name = squareName(square)
        if (session.destinations.has(square)) return `move to ${name}`
        if (session.targets.has(square)) return `shoot at ${name}`
        return `amazon ${name}`
    }

    function onPointerEnter(event: PointerEvent, square: Square) {
        // A tap fires enter and leave round its click; only a real pointer hovers.
        if (event.pointerType === 'touch') return
        hovered = square
    }

    function choose(square: Square) {
        hovered = undefined
        void session.chooseSquare(square)
    }

    function onKey(event: KeyboardEvent, square: Square) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            choose(square)
        }
    }

    // A tap on anything that cannot be chosen lets go of the chosen amazon; Undo lets go from the
    // keyboard.
    function onTapOff(event: MouseEvent) {
        if (
            event.target instanceof Element &&
            event.target.closest('[role="button"]:not([aria-disabled="true"])')
        ) {
            return
        }
        session.letGo()
    }

    // A badge sits at an amazon's near right. On the nearest row of the tilted view the wall in
    // front hides the foot of the square, so the badge rises until its number clears the wall's
    // top, its rim tucked under it.
    function badgeAt(square: Square): { x: number; y: number } {
        const at = view.centre(square)
        const below = 0.2 * CELL * view.tilt
        const wall = 0.5 * CELL * view.tilt - view.lift(WALL_HEIGHT)
        const behind = !view.flat && view.screenCell(square).row === SIDE - 1
        return { x: at.x + 0.27 * CELL, y: at.y + (behind ? Math.min(below, wall - 5) : below) }
    }
</script>

<!-- The shadow at her feet stays on the ground as her body lifts off it. -->
<!-- A choice mark in layers, each one path over every square it marks. -->
{#snippet ornament(layers: Layer[])}
    <g class="mark ornament" {@attach animator.mark}>
        {#each layers as layer, index (index)}
            <path
                d={layer.d}
                class={layer.kind}
                fill-rule={layer.rule ?? 'evenodd'}
                transform={layer.dx === undefined
                    ? undefined
                    : `translate(${layer.dx} ${layer.dy})`}
            ></path>
        {/each}
    </g>
{/snippet}

{#snippet amazonPiece(amazon: Amazon, ghost: boolean)}
    {@const color = amazonColor(amazon.id)}
    {@const heading = ghost ? amazonHeading(view, amazon.facing) : animator.headingOf(amazon, view)}
    <g {@attach ghost ? undefined : animator.amazon(amazon.id, 'piece')}>
        <g {@attach ghost ? undefined : animator.amazon(amazon.id, 'shadow')}>
            <LookImage look={amazonShadowLook(heading, view.flat)} />
        </g>
        <g {@attach ghost ? undefined : animator.amazon(amazon.id, 'body')}>
            <LookImage look={amazonLook(color, heading, view.flat)} />
        </g>
    </g>
{/snippet}

<div class="tap-off" role="presentation" onclick={onTapOff}>
    <svg
        class="amazons-board"
        viewBox={view.viewBox}
        width={view.frame.width}
        height={view.frame.height}
        role="group"
        aria-label="Amazons board"
        {@attach animator.attach}
        {@attach loadLooks}
    >
        <defs>
            <!-- Soft shadows as gradients rather than a blur filter: WebKit leaves the pixels of a
                 removed piece under a filter on screen until something else repaints there. -->
            <radialGradient id="amazons-piece-shadow">
                <stop offset="0.35" stop-color="#140d05" stop-opacity="0.5"></stop>
                <stop offset="1" stop-color="#140d05" stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="amazons-dust">
                <stop offset="0" stop-color="#f4ecd8" stop-opacity="0.95"></stop>
                <stop offset="0.55" stop-color="#e3d5b5" stop-opacity="0.6"></stop>
                <stop offset="1" stop-color="#e3d5b5" stop-opacity="0"></stop>
            </radialGradient>
            <!-- A dust puff's shaded underside, so it shows on the pale stone as on the dark. -->
            <radialGradient id="amazons-dust-shade">
                <stop offset="0" stop-color="#3d2f1c" stop-opacity="0.4"></stop>
                <stop offset="1" stop-color="#3d2f1c" stop-opacity="0"></stop>
            </radialGradient>
        </defs>

        {#if boardReady}
            <image
                href={shadowUrl}
                x={shadowBox.x}
                y={shadowBox.y}
                width={shadowBox.width}
                height={shadowBox.height}
                preserveAspectRatio="none"
                class="still"
            ></image>
            {#if !view.flat}
                <image
                    href={faceUrl}
                    x={view.face.x}
                    y={view.face.y}
                    width={view.face.width}
                    height={view.face.height}
                    preserveAspectRatio="none"
                    class="still"
                ></image>
            {/if}
            <image
                href={topUrl}
                x={view.top.x}
                y={view.top.y}
                width={view.top.width}
                height={view.top.height}
                preserveAspectRatio="none"
                class="still"
            ></image>

            <!-- The crater each arrow left, part of the board under every mark. -->
            {#each animator.arrows as arrow (arrowKey(arrow))}
                {@const at = view.centre(arrow.square)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="still">
                    <g {@attach animator.scar(arrow)}>
                        <LookImage
                            look={craterLookAt(view, arrow.from, arrow.square)}
                            sheet={crater.sheet}
                            looks={crater.looks}
                        />
                    </g>
                </g>
            {/each}
            <image
                href={shadeUrl}
                x={view.top.x}
                y={view.top.y}
                width={view.top.width}
                height={view.top.height}
                preserveAspectRatio="none"
                class="still"
            ></image>

            {#if session.showTerritory}
                <path d={sealedPaths.white} class="territory white"></path>
                <path d={sealedPaths.black} class="territory black"></path>
            {/if}
            {#if recent.from !== undefined}
                <path d={squaresPath(view, [recent.from], RECENT_INSET)} class="recent left"></path>
                <!-- Each side dashed on its own, five dashes from corner to corner. -->
                {#each edgesOf(view, recent.from, RECENT_INSET) as edge, side (side)}
                    <path d={edge} pathLength="9" class="recent edge"></path>
                {/each}
            {/if}
            <path d={recentLanded} class="recent"></path>
            <path d={recentArrow} class="recent"></path>

            <!-- Choices lie on the board under the pieces: a laurel circlet round each amazon that
                 may move, a gold coin where the chosen one may go, a target where her arrow may
                 land. -->
            {@render ornament(laurels(view, movableSquares))}
            {#if chosenSquare !== undefined}
                {@render ornament(laurels(view, [chosenSquare], true))}
            {/if}
            {@render ornament(medallions(view, session.destinations))}
            {@render ornament(archeryTargets(view, session.targets))}

            {#each pieces as piece (piece.kind === 'amazon' ? `a${piece.amazon.id}` : arrowKey(piece.arrow))}
                {#if piece.kind === 'amazon'}
                    {@const at = view.centre(piece.amazon.square)}
                    <g transform="translate({round(at.x)} {round(at.y)})" class="piece">
                        {@render amazonPiece(piece.amazon, false)}
                    </g>
                {:else}
                    {@const at = view.centre(piece.arrow.square)}
                    <g transform="translate({round(at.x)} {round(at.y + sink)})" class="piece">
                        <g {@attach animator.arrow(piece.arrow)}>
                            <LookImage
                                look={arrowLook(
                                    headingOf(view, piece.arrow.from, piece.arrow.square),
                                    view.flat
                                )}
                            />
                        </g>
                    </g>
                {/if}
            {/each}

            {#if hoveredDestination !== undefined && session.chosen}
                {@const at = view.centre(hoveredDestination)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                    {@render amazonPiece(
                        {
                            ...session.chosen,
                            square: hoveredDestination,
                            facing: facingAlong(session.chosen.square, hoveredDestination)
                        },
                        true
                    )}
                </g>
            {/if}
            {#if hoveredTarget !== undefined && session.shooter}
                {@const at = view.centre(hoveredTarget)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                    <LookImage
                        look={arrowLook(
                            headingOf(view, session.shooter.square, hoveredTarget),
                            view.flat
                        )}
                    />
                </g>
            {/if}

            <!-- Each amazon's room, above the pieces so nothing nearer hides it. -->
            {#if session.showRoom}
                {#each animator.amazons as amazon (amazon.id)}
                    {@const region = roomRegions.get(amazon.id)}
                    {#if region && !animator.moving.has(amazon.id)}
                        {@const at = badgeAt(amazon.square)}
                        <g transform="translate({round(at.x)} {round(at.y)})" class="badge">
                            <circle r="7.5" class:sealed={region.owner !== undefined}></circle>
                            <text dy={3.5} class="badge-text">{region.empty.length}</text>
                        </g>
                    {/if}
                {/each}
            {/if}

            <!-- Above the pieces at rest: dust from a strike or a leap, under the amazon landing
                 in it; amazons on the move; arrows in flight. -->
            {#each animator.dust as puff (puff.key)}
                <g transform="translate({round(puff.at.x)} {round(puff.at.y)})" class="piece">
                    <g {@attach animator.dustPuff(puff.key)} opacity="0">
                        <ellipse
                            cy={0.14 * CELL * view.tilt}
                            rx={0.5 * CELL}
                            ry={0.4 * CELL * view.tilt}
                            fill="url(#amazons-dust-shade)"
                        ></ellipse>
                        <ellipse
                            rx={0.5 * CELL}
                            ry={0.5 * CELL * view.tilt}
                            fill="url(#amazons-dust)"
                        ></ellipse>
                    </g>
                </g>
            {/each}
            {#each moving as amazon (amazon.id)}
                {@const at = view.centre(amazon.square)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="piece">
                    {@render amazonPiece(amazon, false)}
                </g>
            {/each}
            {#each animator.flights as flight (flight.id)}
                <g {@attach animator.flier(flight.id, 'shadow')} opacity="0" class="piece">
                    <ellipse
                        rx={0.32 * CELL}
                        ry={0.1 * CELL * view.tilt}
                        fill="url(#amazons-piece-shadow)"
                    ></ellipse>
                </g>
                <g {@attach animator.flier(flight.id, 'body')} opacity="0" class="piece">
                    <LookImage look={FLYING_ARROW} />
                </g>
            {/each}

            <!-- The near wall stands in front of the nearest row, hiding the feet of whatever is
                 on it, but for what flies higher. -->
            {#if !view.flat}
                <image
                    href={wallUrl}
                    x={view.top.x}
                    y={view.top.y}
                    width={view.top.width}
                    height={view.top.height}
                    preserveAspectRatio="none"
                    class="still"
                ></image>
            {/if}
            {#if session.showCoordinates}
                {#each view.labels as label (label.key)}
                    <text
                        transform="translate({round(label.at.x)} {round(
                            label.at.y
                        )}) scale(1 {view.tilt})"
                        dy={LABEL_SIZE * 0.35}
                        class="coordinate-label">{label.text}</text
                    >
                {/each}
            {/if}

            <g class="targets">
                {#each clickable as square (square)}
                    <path
                        d={pathOf(view.squareCorners(square))}
                        class="target-area"
                        role="button"
                        tabindex="0"
                        aria-label={labelOf(square)}
                        onclick={() => choose(square)}
                        onkeydown={(event) => onKey(event, square)}
                        onpointerenter={(event) => onPointerEnter(event, square)}
                        onpointerleave={() => (hovered = undefined)}
                    ></path>
                {/each}
            </g>
        {/if}
    </svg>
</div>

<style>
    .tap-off {
        display: contents;
    }

    .amazons-board {
        overflow: visible;
        user-select: none;
    }

    .still,
    .piece,
    .ghost,
    .territory,
    .recent,
    .mark,
    .coordinate-label {
        pointer-events: none;
    }

    .ghost {
        opacity: 0.55;
    }

    .territory {
        stroke-linejoin: round;
    }

    .territory.white {
        fill: #fff7e4;
        fill-opacity: 0.32;
        stroke: #fff7e4;
        stroke-opacity: 0.5;
        stroke-width: 1;
    }

    .territory.black {
        fill: #0f0b08;
        fill-opacity: 0.3;
        stroke: #0f0b08;
        stroke-opacity: 0.4;
        stroke-width: 1;
    }

    .recent {
        fill: var(--amazons-recent);
        fill-opacity: 0.26;
        stroke: var(--amazons-recent);
        stroke-opacity: 0.7;
        stroke-width: 1.2;
    }

    .recent.left {
        stroke: none;
    }

    .recent.edge {
        fill: none;
        stroke-width: 1.6;
        stroke-dasharray: 1 1;
    }

    /* Carved into the border: dark ink, set on the alphabetic baseline with a dy in user units,
       as WebKit misplaces a central baseline under the board's zoom. */
    .coordinate-label {
        fill: #2a2318;
        fill-opacity: 0.72;
        font-size: 15px;
        font-weight: 700;
        letter-spacing: 0.6px;
        text-anchor: middle;
    }

    .mark {
        fill: none;
    }

    /* Gold and paint in relief, lit from the far left. */
    .ornament .brass-cast {
        fill: rgb(20 8 0 / 0.45);
    }

    .ornament .brass-shade {
        fill: #5a3608;
    }

    .ornament .brass-light {
        fill: #fff1bd;
    }

    .ornament .brass-face {
        fill: #c8962f;
    }

    .ornament .brass-round {
        fill: #e8bb55;
    }

    .ornament .brass-gleam {
        fill: #fff1bd;
        fill-opacity: 0.85;
    }

    .ornament .chosen-glow {
        fill: #f2c14e;
        fill-opacity: 0.35;
    }

    .ornament .target-cast {
        fill: rgb(20 8 0 / 0.4);
    }

    .ornament .target-side {
        fill: #8a6630;
    }

    .ornament .target-straw {
        fill: #d9b766;
    }

    .ornament .target-binding {
        fill: #8a6630;
    }

    .ornament .target-line {
        fill: #3a2414;
    }

    .ornament .target-red {
        fill: #c9302c;
    }

    .ornament .target-cream {
        fill: #f4ead2;
    }

    .ornament .target-gold {
        fill: #f2c14e;
    }

    .ornament .target-sheen {
        fill: #ffffff;
        fill-opacity: 0.18;
    }

    .ornament .chosen-halo {
        fill: #f2c14e;
        fill-opacity: 0.22;
    }

    .ornament .leaf-edge {
        fill: #5a3608;
    }

    .ornament .leaf-rim {
        fill: #fff1bd;
    }

    .ornament .coin-edge {
        fill: #8a5a18;
    }

    .ornament .coin-well {
        fill: #6e4510;
    }

    .ornament .leaf-dim {
        fill: #b07d25;
    }

    .ornament .leaf-lit {
        fill: #f0cc68;
    }

    .badge {
        pointer-events: none;
    }

    .badge circle {
        fill: #f3ecdc;
        stroke: #2a2318;
        stroke-width: 1;
    }

    .badge circle.sealed {
        fill: #e9d48f;
    }

    .badge-text {
        fill: #1d170f;
        font-size: 10px;
        font-weight: 700;
        text-anchor: middle;
    }

    .target-area {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .target-area:focus-visible {
        stroke: var(--amazons-mark);
        stroke-width: 2;
    }
</style>
