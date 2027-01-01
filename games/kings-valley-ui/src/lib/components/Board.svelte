<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Color } from '@tabletop/common'
    import {
        CellShape,
        type BoardStyle,
        type Cell,
        type Piece,
        type Pillar
    } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CELL, LABEL_SIZE, round, BOARD_DEPTH, RAISED, ROW_DEPTH } from '$lib/board/view.js'
    import {
        boardShadowLook,
        boardTopLook,
        lookSheetOf,
        KNOCK_TIPS,
        pieceLook,
        tippedLook,
        tipSheetOf,
        pillarKind,
        pillarLook
    } from '$lib/board/looks.js'
    import {
        cellsPath,
        chevronsPath,
        dashedCellsPath,
        ellipsesPath,
        studsPath,
        hoverRing,
        type HoverRing
    } from '$lib/board/marks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEETS, type LookSheet } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded } from '$lib/board/decodedImages.svelte.js'
    import { viewPictures } from '$lib/board/viewPictures.js'
    import {
        BoardAnimator,
        pieceKey,
        pillarKey,
        CROWN,
        type Crowned,
        type Particle
    } from '$lib/animators/boardAnimator.svelte.js'
    import { lastTurn } from '$lib/history/lastTurn.js'
    import { facingOf, fileLine, headingOf } from '$lib/board/facing.js'
    import LookImage from './LookImage.svelte'

    const session = getGameSession()

    const FACE_COLORS: Record<BoardStyle, [string, string]> = {
        trident: ['#4e3d2a', '#261d14'],
        throne: ['#2a2627', '#0f0d0e']
    }
    const animator = new BoardAnimator(session)
    // Each from its brightest to its deepest.
    const GLORY = {
        stag: ['#fff6d6', '#f2c14e', '#c98a1a'],
        dragon: ['#fff0c8', '#ff9a3c', '#d23a12']
    }

    const view = $derived(session.view)
    const board = $derived(session.gameState.board)
    const geometry = $derived(view.geometry)
    const topLook = $derived(boardTopLook(view, session.shownStyle, LOOK_URLS))
    const topUrl = $derived(LOOK_URLS[topLook])
    const topBox = $derived(
        !view.flat && `${topLook}-flat` in LOOK_URLS
            ? {
                  ...view.top,
                  y: view.top.y - view.lift(RAISED),
                  height: view.top.height + view.lift(RAISED)
              }
            : view.top
    )
    const shadowUrl = $derived(LOOK_URLS[boardShadowLook(view)])
    const faceColors = $derived(FACE_COLORS[session.shownStyle])
    const pillar = $derived(pillarKind(session.shownStyle))
    const sheet = $derived(LOOK_SHEETS[lookSheetOf(view.pieceSet, view.flat)])
    const tipSheet: LookSheet | undefined = $derived(
        view.flat ? undefined : LOOK_SHEETS[tipSheetOf(view.pieceSet)]
    )
    // The board on show and the pieces first, then the board's shadow and the tipped kings at low
    // priority: a king knocked before they are ready only tips sideways.
    const loadLooks: Attachment = () => {
        void Promise.all([decodeImage(topUrl), decodeImage(sheet.url)]).then(() => {
            void decodeImage(shadowUrl, 'low')
            if (tipSheet !== undefined) void decodeImage(tipSheet.url, 'low')
        })
    }
    // A view switched to is drawn once all its pictures are ready, the last one held till then.
    const loadWanted: Attachment = () => {
        for (const url of viewPictures(session.wantedView, session.boardStyle))
            void decodeImage(url)
    }
    const boardReady = $derived(isDecoded(topUrl) && isDecoded(sheet.url))

    const shadowBox = $derived({
        x: view.top.x - CELL,
        y: view.top.y - CELL * view.tilt + (view.flat ? 0 : view.lift(BOARD_DEPTH)),
        width: view.top.width + 2 * CELL,
        height: view.top.height + 2 * CELL * view.tilt
    })

    type Thing =
        | { kind: 'piece'; key: string; piece: Piece; cell: Cell }
        | { kind: 'pillar'; key: string; pillar?: Pillar; cell: Cell; place: number }
    type Standing = Thing | { kind: 'pennant'; key: string; cell: Cell }
    const standing: Standing[] = $derived(
        [
            ...animator.pieces.map((piece): Standing => ({
                kind: 'piece',
                key: pieceKey(piece),
                piece,
                cell: piece.cell
            })),
            ...animator.pillars.map((pillar): Standing => ({
                kind: 'pillar',
                key: pillarKey(pillar),
                pillar,
                cell: pillar.cell,
                place: pillar.id
            })),
            ...[...geometry.fixedPillars]
                .toSorted((a, b) => a - b)
                .map((cell, place): Standing => ({
                    kind: 'pillar',
                    key: `fixed-${cell}`,
                    cell,
                    place
                })),
            ...[...session.slides.keys()].map((cell): Standing => ({
                kind: 'pennant',
                key: `pennant-${cell}`,
                cell
            }))
        ].toSorted(drawnBefore)
    )
    function depthOf(thing: Standing): number {
        return animator.depths.get(thing.key) ?? view.depthOf(thing.cell)
    }
    function isKing(thing: Standing): boolean {
        return thing.kind === 'piece' && board.isKing(thing.piece.id)
    }
    // A king's antlers or crest reach over its neighbours, so it goes after those beside it in its
    // row; seen from straight above, after all of them.
    function drawnBefore(a: Standing, b: Standing): number {
        const kingFirst = Number(isKing(a)) - Number(isKing(b))
        if (view.flat && kingFirst !== 0) return kingFirst
        const nearer = depthOf(a) - depthOf(b)
        const sameRow = Math.abs(nearer) < ROW_DEPTH / 2
        return sameRow && kingFirst !== 0 ? kingFirst : nearer
    }

    const recent = $derived(lastTurn(session.actions.slice(0, session.gameState.actionCount)))

    const recentTo = $derived(recent.to === undefined ? '' : cellsPath(view, [recent.to], 0.04))
    const recentFrom = $derived(
        recent.from === undefined ? '' : cellsPath(view, [recent.from], 0.04)
    )
    const recentFromDashes = $derived(
        recent.from === undefined ? '' : dashedCellsPath(view, [recent.from], 0.04, 3.2, 2.4)
    )

    const movableCells = $derived(session.movable.map((piece) => piece.cell))
    const pushableCells = $derived(session.pushable.map((pillar) => pillar.cell))
    const chosenCell = $derived(session.chosenPiece?.cell ?? session.chosenPillar?.cell)
    const choiceCells = $derived([...movableCells, ...pushableCells])
    const moverPlayerId = $derived(session.gameState.turnManager.currentTurn()?.playerId)
    const moverIsDragon = $derived(
        moverPlayerId !== undefined && session.sideOf(moverPlayerId) === Color.Black
    )
    // The swords' mound spreads past anything on the floor round it and would hide it, so a
    // thicket's ring, chosen or not, hangs round the swords instead.
    const HOVER = { radius: 0.42, height: 0.23 }
    const hovering = $derived(pillar === 'thicket' ? pushableCells : [])
    const groundRings = $derived(pillar === 'thicket' ? movableCells : choiceCells)
    const chosenCells = $derived(
        chosenCell === undefined || hovering.includes(chosenCell) ? [] : [chosenCell]
    )
    const hoverRings = $derived(
        new Map(
            hovering.map((cell) => {
                const chosen = cell === chosenCell
                const ring = hoverRing(
                    view,
                    cell,
                    HOVER.radius + (chosen ? 0.02 : 0),
                    HOVER.height,
                    chosen ? 0.1 : 0.075,
                    armies,
                    studs
                )
                return [cell, { ...ring, chosen }]
            })
        )
    )
    const armies = $derived(fileLine(view))
    const studs = $derived(view.shape === CellShape.Hex ? 6 : 4)
    const stops = $derived([...session.slides.keys()])
    const pushSteps = $derived(
        session.chosenPillar
            ? [...session.pushTargets].map((cell) => ({
                  cell,
                  heading: view.heading(session.chosenPillar?.cell ?? cell, cell)
              }))
            : []
    )

    let hovered: Cell | undefined = $state()
    const ghost = $derived.by(() => {
        if (hovered === undefined || session.updatingVisibleState) return undefined
        if (session.chosenPiece && session.slides.has(hovered)) {
            const piece = session.chosenPiece
            return { cell: hovered, look: lookOfPiece(piece, headingOf(view, piece.cell, hovered)) }
        }
        if (session.chosenPillar && session.pushTargets.has(hovered)) {
            return {
                cell: hovered,
                look: pillarLook(view.flat, pillar, session.chosenPillar.id)
            }
        }
        return undefined
    })

    const clickable = $derived(
        new Set<Cell>([...movableCells, ...pushableCells, ...stops, ...session.pushTargets])
    )

    // Outlined under the pieces: the target areas lie over everything, and their outline would cross
    // them. A target removed with its choice may leave without a blur, so only one still there counts.
    let keyed: Cell | undefined = $state()
    const keyedPath = $derived(
        keyed !== undefined && clickable.has(keyed) ? cellsPath(view, [keyed], 0.06) : ''
    )

    function onFocus(event: FocusEvent, cell: Cell) {
        keyed =
            event.currentTarget instanceof Element && event.currentTarget.matches(':focus-visible')
                ? cell
                : undefined
    }

    function onBlur(cell: Cell) {
        if (keyed === cell) keyed = undefined
    }

    const groundDust = $derived(
        session.shownStyle === 'trident' ? ['#c8b28a', '#b59c74'] : ['#dcd8cf', '#c4bfb4']
    )

    const poofDust = $derived(session.shownStyle === 'trident' ? '#d8d2c4' : '#8f8a80')

    function facingOfPiece(piece: Piece): number {
        return (
            animator.turning.get(pieceKey(piece)) ??
            facingOf(view, session.lineup, board.sideOf(piece.id), animator.moves.get(piece.id))
        )
    }

    function lookOfPiece(piece: Piece, heading = facingOfPiece(piece)): string {
        const place = piece.id % board.piecesPerSide
        return pieceLook(board.sideOf(piece.id), place, view.flat, heading)
    }

    type Shown = { look: string; sheet: LookSheet }

    function shownLook(piece: Piece): Shown {
        const upright = { look: lookOfPiece(piece), sheet }
        const degrees = animator.tipping.get(pieceKey(piece))
        if (degrees === undefined || tipSheet === undefined || !isDecoded(tipSheet.url)) {
            return upright
        }
        const tips = tipSheet
        const side = board.sideOf(piece.id)
        const heading = facingOfPiece(piece)
        const nearest = [0, ...KNOCK_TIPS]
            .filter((tip) => tip === 0 || tips.looks[tippedLook(side, heading, tip)] !== undefined)
            .reduce((best, tip) =>
                Math.abs(tip - degrees) < Math.abs(best - degrees) ? tip : best
            )
        return nearest === 0 ? upright : { look: tippedLook(side, heading, nearest), sheet: tips }
    }

    function labelOf(cell: Cell): string {
        const name = geometry.name(cell)
        if (session.slides.has(cell)) return `slide to ${name}`
        if (session.pushTargets.has(cell)) return `push to ${name}`
        if (pushableCells.includes(cell)) return `pillar ${name}`
        const piece = board.pieceAt(cell)
        return `${piece && board.isKing(piece.id) ? 'king' : 'soldier'} ${name}`
    }

    function onPointerEnter(event: PointerEvent, cell: Cell) {
        // A tap fires enter and leave round its click; only a real pointer hovers.
        if (event.pointerType === 'touch') return
        hovered = cell
    }

    function choose(cell: Cell) {
        hovered = undefined
        void session.chooseCell(cell)
    }

    function onKey(event: KeyboardEvent, cell: Cell) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            choose(cell)
        }
    }

    function onTapOff(event: MouseEvent) {
        if (
            event.target instanceof Element &&
            event.target.closest('[role="button"]:not([aria-disabled="true"])')
        ) {
            return
        }
        session.letGo()
    }

    const shadowR = { piece: 0.5 * CELL, pillar: 0.34 * CELL }
</script>

{#snippet thrown(particle: Particle)}
    <g {@attach animator.particle(particle.key)} opacity="0" class="piece">
        {#if particle.kind === 'drop'}
            <ellipse class="drop" rx="1.1" ry="1.6"></ellipse>
        {:else if particle.kind === 'grit'}
            <ellipse class="grit" rx="0.9" ry="0.8"></ellipse>
        {:else}
            {@const r = (particle.kind === 'poof' ? 0.3 : 0.17) * CELL}
            <ellipse
                rx={r}
                ry={r * view.tilt}
                fill={particle.kind === 'dust'
                    ? 'url(#kv-ground-dust)'
                    : particle.kind === 'poof'
                      ? 'url(#kv-poof)'
                      : 'url(#kv-mist)'}
            ></ellipse>
        {/if}
    </g>
{/snippet}

{#snippet glory(crowned: Crowned, layer: 'ground' | 'behind' | 'front')}
    {@const at = view.centre(geometry.valley)}
    {@const side = crowned.dragon ? 'dragon' : 'stag'}
    {@const [bright, , deep] = GLORY[side]}
    <g transform="translate({round(at.x)} {round(at.y)})" class="piece">
        {#if layer === 'ground'}
            <g {@attach animator.glory('pool')}>
                <ellipse
                    opacity="0"
                    rx={0.85 * CELL}
                    ry={0.85 * CELL * view.tilt}
                    fill="url(#kv-glory-{side}-pool)"
                ></ellipse>
            </g>
            {#each [0, 1] as i (i)}
                <g {@attach animator.glory(`ring-${i}`)}>
                    <ellipse
                        opacity="0"
                        rx={1.6 * CELL}
                        ry={1.6 * CELL * view.tilt}
                        fill="none"
                        stroke={deep}
                        stroke-width="3.5"
                    ></ellipse>
                    <ellipse
                        opacity="0"
                        rx={1.6 * CELL}
                        ry={1.6 * CELL * view.tilt}
                        fill="none"
                        stroke={bright}
                        stroke-width="1.2"
                    ></ellipse>
                </g>
            {/each}
        {:else}
            {#if layer === 'behind'}
                <g transform="translate(0 {round(-view.lift(0.75))})">
                    <g {@attach animator.glory('halo')}>
                        <circle opacity="0" r={0.85 * CELL} fill="url(#kv-glory-{side}-halo)"
                        ></circle>
                    </g>
                </g>
            {/if}
            {@const rx = (view.flat ? CROWN.above : CROWN.reach) * CELL}
            {@const ry = rx * view.tilt}
            {@const arc = `M${-rx} 0 A${rx} ${round(ry)} 0 0 ${layer === 'behind' ? 1 : 0} ${rx} 0`}
            <g transform="translate(0 {round(-view.lift(CROWN.height))})">
                <g {@attach animator.glory(`crown-${layer}`)}>
                    <path opacity="0" d={arc} fill="none" stroke={deep} stroke-width="3.2"></path>
                    <path opacity="0" d={arc} fill="none" stroke={bright} stroke-width="1.3"></path>
                </g>
            </g>
            {#each animator.sparks as spark (spark.key)}
                {#if spark.behind === (layer === 'behind')}
                    <g {@attach animator.glory(spark.key)}>
                        <circle opacity="0" r={0.11 * CELL} fill="url(#kv-glory-{side}-spark)"
                        ></circle>
                    </g>
                {/if}
            {/each}
        {/if}
    </g>
{/snippet}

{#snippet relief(d: string, kind: 'line' | 'solid', lift = 1)}
    <path {d} class="cast {kind}" transform="translate({1.2 * lift} {1.8 * lift})"></path>
    <path {d} class="shade {kind}" transform="translate(0.6 0.9)"></path>
    <path {d} class="light {kind}" transform="translate(-0.6 -0.9)"></path>
    <path {d} class="face {kind}"></path>
{/snippet}

{#snippet hanging(part: HoverRing, chosen: boolean)}
    <g class="marks">
        {#if chosen}
            <g class="mark chosen" {@attach animator.mark}>
                {@render relief(part.ring, 'line', 1.8)}
                {@render relief(part.studs, 'solid', 1.8)}
            </g>
        {:else}
            <g class="mark" class:dim={chosenCell !== undefined} {@attach animator.markSet}>
                {@render relief(part.ring, 'line')}
                {@render relief(part.studs, 'solid')}
            </g>
        {/if}
    </g>
{/snippet}

{#snippet pennant(cell: Cell)}
    {@const at = view.centre(cell)}
    {@const top = -view.lift(0.62)}
    {@const w = 0.36 * CELL}
    {@const h = 0.22 * CELL}
    <g
        transform="translate({round(at.x)} {round(at.y)})"
        class="pennant"
        class:dragon={moverIsDragon}
        {@attach animator.mark}
    >
        <ellipse rx={0.09 * CELL} ry={0.09 * CELL * view.tilt} class="pennant-foot"></ellipse>
        <path d="M0 0 L{round(0.34 * CELL)} {round(0.14 * CELL * view.tilt)}" class="pennant-cast"
        ></path>
        <path d="M0 0 V{round(top)}" class="pennant-pin"></path>
        <path d="M-0.4 0 V{round(top)}" class="pennant-pin-light"></path>
        <path
            d="M0.6 {round(top + 1)} L{round(w)} {round(top + 0.25 * h)} L{round(0.72 * w)} {round(
                top + 0.55 * h
            )} L{round(w)} {round(top + 0.95 * h)} L0.6 {round(top + h)} Z"
            class="pennant-cloth"
        ></path>
        <path
            d="M{round(0.42 * w)} {round(top + 0.12 * h)} L{round(0.72 * w)} {round(
                top + 0.2 * h
            )} L{round(0.6 * w)} {round(top + 0.55 * h)} L{round(0.72 * w)} {round(
                top + 0.92 * h
            )} L{round(0.42 * w)} {round(top + 0.96 * h)} Z"
            class="pennant-fold"
        ></path>
        <circle cy={round(top - 0.6)} r="1.5" class="pennant-finial"></circle>
    </g>
{/snippet}

{#snippet thing(item: Thing)}
    {@const at = view.centre(item.cell)}
    {@const shadow = shadowR[item.kind]}
    <g transform="translate({round(at.x)} {round(at.y)})" class="piece">
        <g {@attach animator.node(item.key, 'piece')}>
            <ellipse
                cx={0.05 * CELL}
                cy={0.04 * CELL * view.tilt}
                rx={shadow}
                ry={shadow * view.tilt}
                fill="url(#kv-piece-shadow)"
            ></ellipse>
            <g {@attach animator.node(item.key, 'body')}>
                {#if item.kind === 'piece'}
                    {@const shown = shownLook(item.piece)}
                    <LookImage look={shown.look} sheet={shown.sheet} />
                {:else}
                    <LookImage look={pillarLook(view.flat, pillar, item.place)} {sheet} />
                {/if}
            </g>
        </g>
    </g>
{/snippet}

<div class="tap-off" role="presentation" onclick={onTapOff}>
    <svg
        class="kv-board"
        viewBox={view.viewBox}
        width={view.frame.width}
        height={view.frame.height}
        role="group"
        aria-label="King's Valley board"
        {@attach animator.attach}
        {@attach loadLooks}
        {@attach loadWanted}
    >
        <defs>
            <!-- Soft shadows as gradients rather than a blur filter: WebKit leaves the pixels of a
                 removed piece under a filter on screen until something else repaints there. -->
            <radialGradient id="kv-piece-shadow">
                <stop offset="0.35" stop-color="#0c0a08" stop-opacity="0.55"></stop>
                <stop offset="1" stop-color="#0c0a08" stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="kv-dust">
                <stop offset="0" stop-color="#d8d2c4" stop-opacity="0.85"></stop>
                <stop offset="1" stop-color="#d8d2c4" stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="kv-ground-dust">
                <stop offset="0" stop-color={groundDust[0]} stop-opacity="0.9"></stop>
                <stop offset="0.55" stop-color={groundDust[1]} stop-opacity="0.45"></stop>
                <stop offset="1" stop-color={groundDust[1]} stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="kv-poof">
                <stop offset="0" stop-color={poofDust} stop-opacity="0.85"></stop>
                <stop offset="1" stop-color={poofDust} stop-opacity="0"></stop>
            </radialGradient>
            <radialGradient id="kv-mist">
                <stop offset="0" stop-color="#f2f7f5" stop-opacity="0.85"></stop>
                <stop offset="1" stop-color="#f2f7f5" stop-opacity="0"></stop>
            </radialGradient>
            {#each Object.entries(GLORY) as [side, [bright, mid, deep]] (side)}
                <radialGradient id="kv-glory-{side}-pool">
                    <stop offset="0" stop-color={bright} stop-opacity="0.9"></stop>
                    <stop offset="0.4" stop-color={mid} stop-opacity="0.55"></stop>
                    <stop offset="1" stop-color={deep} stop-opacity="0"></stop>
                </radialGradient>
                <radialGradient id="kv-glory-{side}-halo">
                    <stop offset="0" stop-color={bright} stop-opacity="0.95"></stop>
                    <stop offset="0.35" stop-color={mid} stop-opacity="0.6"></stop>
                    <stop offset="1" stop-color={deep} stop-opacity="0"></stop>
                </radialGradient>
                <radialGradient id="kv-glory-{side}-spark">
                    <stop offset="0" stop-color="#fff"></stop>
                    <stop offset="0.35" stop-color={bright}></stop>
                    <stop offset="1" stop-color={mid} stop-opacity="0"></stop>
                </radialGradient>
            {/each}
            <linearGradient id="kv-face" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color={faceColors[0]}></stop>
                <stop offset="1" stop-color={faceColors[1]}></stop>
            </linearGradient>
        </defs>

        {#if boardReady}
            {#if isDecoded(shadowUrl)}
                <image
                    href={shadowUrl}
                    x={shadowBox.x}
                    y={shadowBox.y}
                    width={shadowBox.width}
                    height={shadowBox.height}
                    preserveAspectRatio="none"
                    class="still"
                ></image>
            {/if}
            {#each view.faces as face, index (index)}
                <path d={face.path} fill="url(#kv-face)" class="still"></path>
                <path
                    d={face.path}
                    fill="#000"
                    fill-opacity={round(0.35 * (1 - face.facing))}
                    class="still"
                ></path>
            {/each}
            <image
                href={topUrl}
                x={topBox.x}
                y={topBox.y}
                width={topBox.width}
                height={topBox.height}
                preserveAspectRatio="none"
                class="still"
            ></image>

            <g class="last-turn">
                <path d={recentFrom} class="recent from fill"></path>
                <path d={recentFromDashes} class="recent from under"></path>
                <path d={recentFromDashes} class="recent from over"></path>
                <path d={recentTo} class="recent to under"></path>
                <path d={recentTo} class="recent to over"></path>
            </g>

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

            <g class="marks">
                <g class="mark" class:dim={chosenCell !== undefined} {@attach animator.markSet}>
                    {@render relief(ellipsesPath(view, groundRings, 0.42), 'line')}
                    {@render relief(
                        studsPath(view, groundRings, 0.42, 0.075, armies, studs),
                        'solid'
                    )}
                </g>
                <g class="mark chosen" {@attach animator.mark}>
                    {@render relief(ellipsesPath(view, chosenCells, 0.44), 'solid', 1.8)}
                    <path d={ellipsesPath(view, chosenCells, 0.36)} class="sunk"></path>
                    {@render relief(ellipsesPath(view, chosenCells, 0.44), 'line', 1.8)}
                    {@render relief(
                        studsPath(view, chosenCells, 0.44, 0.1, armies, studs),
                        'solid',
                        1.8
                    )}
                </g>
                <g class="mark" {@attach animator.markSet}>
                    <!-- Outlined, and large enough to show round the chosen pillar where it stands
                         in front, as when it is pushed away from the viewer. -->
                    {@render relief(
                        cellsPath(
                            view,
                            pushSteps.map((step) => step.cell),
                            0.07
                        ),
                        'line'
                    )}
                    {@render relief(chevronsPath(view, pushSteps, 0.42), 'solid')}
                </g>
            </g>

            <path d={keyedPath} class="keyed under"></path>
            <path d={keyedPath} class="keyed over"></path>

            {#each animator.particles as particle (particle.key)}
                {#if particle.layer === 'behind'}
                    {@render thrown(particle)}
                {/if}
            {/each}

            {#if animator.crowned}
                {@render glory(animator.crowned, 'ground')}
            {/if}

            {#each standing as item (item.key)}
                {#if item.key === animator.crowned?.key}
                    {@render glory(animator.crowned, 'behind')}
                {/if}
                {@const hung = item.kind === 'pillar' ? hoverRings.get(item.cell) : undefined}
                {#if hung}
                    {@render hanging(hung.back, hung.chosen)}
                {/if}
                {#if item.kind === 'pennant'}
                    {@render pennant(item.cell)}
                {:else}
                    {@render thing(item)}
                {/if}
                {#if hung}
                    {@render hanging(hung.front, hung.chosen)}
                {/if}
                {#if item.key === animator.crowned?.key}
                    {@render glory(animator.crowned, 'front')}
                {/if}
                {#if item.key === animator.impactAfter}
                    {#each animator.particles as particle (particle.key)}
                        {#if particle.layer === 'impact'}
                            {@render thrown(particle)}
                        {/if}
                    {/each}
                {/if}
            {/each}

            {#if ghost}
                {@const at = view.centre(ghost.cell)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="ghost">
                    <LookImage look={ghost.look} {sheet} />
                </g>
            {/if}

            {#each animator.particles as particle (particle.key)}
                {#if particle.layer === 'front'}
                    {@render thrown(particle)}
                {/if}
            {/each}

            <g class="targets">
                {#each clickable as cell (cell)}
                    <path
                        d={cellsPath(view, [cell])}
                        class="target-area"
                        role="button"
                        tabindex="0"
                        aria-label={labelOf(cell)}
                        onclick={() => choose(cell)}
                        onkeydown={(event) => onKey(event, cell)}
                        onfocus={(event) => onFocus(event, cell)}
                        onblur={() => onBlur(cell)}
                        onpointerenter={(event) => onPointerEnter(event, cell)}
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

    .kv-board {
        overflow: visible;
        user-select: none;
    }

    .still,
    .piece,
    .marks,
    .ghost,
    .recent,
    .mark,
    .coordinate-label {
        pointer-events: none;
    }

    .ghost {
        opacity: 0.55;
    }

    .recent {
        stroke-linejoin: round;
    }

    .recent.under {
        fill: none;
        stroke: rgb(0 0 0 / 0.6);
        stroke-width: 3.6;
    }

    .recent.over {
        fill: var(--kv-recent);
        stroke: var(--kv-recent);
        stroke-width: 1.6;
    }

    .recent.to.over {
        fill-opacity: 0.24;
    }

    .recent.from.fill {
        fill: var(--kv-recent);
        fill-opacity: 0.1;
    }

    .recent.from.over {
        fill: none;
    }

    /* Carved into the border: dark ink, set on the alphabetic baseline with a dy in user units,
       as WebKit misplaces a central baseline under the board's zoom. */
    .coordinate-label {
        fill: #1f1d1a;
        fill-opacity: 0.7;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.6px;
        text-anchor: middle;
    }

    /* Both sides' in steel: the Stag's gold would sink into its gilt helms, the Dragon's crimson
       into its helms' crimson rims, and the pennants carry the side. */
    .marks {
        --face: #aeb6bf;
        --lit: #f2f5f8;
        --shaded: #2b3138;
    }

    .marks path {
        stroke-linejoin: round;
    }

    .marks .line {
        fill: none;
        stroke-width: 2.2;
    }

    .marks .solid {
        stroke: none;
    }

    .marks .cast.line {
        stroke: rgb(10 5 0 / 0.5);
    }

    .marks .cast.solid {
        fill: rgb(10 5 0 / 0.5);
    }

    .marks .shade.line {
        stroke: var(--shaded);
    }

    .marks .shade.solid {
        fill: var(--shaded);
    }

    .marks .light.line {
        stroke: var(--lit);
    }

    .marks .light.solid {
        fill: var(--lit);
    }

    .marks .face.line {
        stroke: var(--face);
    }

    .marks .face.solid {
        fill: var(--face);
    }

    .marks .chosen .line {
        stroke-width: 3;
    }

    /* Faded shape by shape rather than as a group, which a phone would draw offscreen at the
       board's size. Its shadow goes, as its edges would show through it. */
    .marks .dim .cast {
        display: none;
    }

    .marks .dim .shade,
    .marks .dim .light,
    .marks .dim .face {
        stroke-opacity: 0.35;
        fill-opacity: 0.35;
    }

    .marks .sunk {
        fill: var(--shaded);
        fill-opacity: 0.6;
    }

    .pennant {
        pointer-events: none;
        --field: #d9a93a;
        --edge: #1c1a17;
    }

    .pennant.dragon {
        --field: #262b2a;
        --edge: #b3262a;
    }

    .pennant-foot {
        fill: rgb(10 5 0 / 0.45);
    }

    .pennant-cast {
        stroke: rgb(10 5 0 / 0.35);
        stroke-width: 1.4;
        stroke-linecap: round;
    }

    .pennant-pin {
        stroke: #3a3e45;
        stroke-width: 1.6;
        stroke-linecap: round;
    }

    .pennant-pin-light {
        stroke: #e8ebef;
        stroke-width: 0.6;
    }

    .pennant-cloth {
        fill: var(--field);
        stroke: var(--edge);
        stroke-width: 1.2;
        stroke-linejoin: round;
    }

    .pennant-fold {
        fill: #000;
        fill-opacity: 0.22;
    }

    .pennant-finial {
        fill: #e2b43c;
        stroke: #5a3a08;
        stroke-width: 0.6;
    }

    .target-area {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    /* The keyboard's cell: white over black, as the other titles mark it. */
    .keyed {
        fill: none;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .keyed.under {
        stroke: #000;
        stroke-width: 4.4;
    }

    .keyed.over {
        stroke: #fff;
        stroke-width: 2;
    }

    .grit {
        fill: rgb(88 74 56 / 0.95);
    }

    .drop {
        fill: rgb(226 238 238 / 0.9);
    }
</style>
