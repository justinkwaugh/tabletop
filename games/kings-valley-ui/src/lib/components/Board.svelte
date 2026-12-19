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
        studsPath
    } from '$lib/board/marks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { LOOK_SHEETS, type LookSheet } from '$lib/board/pieceLooks.js'
    import { decodeImage, isDecoded } from '$lib/board/decodedImages.svelte.js'
    import {
        BoardAnimator,
        pieceKey,
        pillarKey,
        type Particle
    } from '$lib/animators/boardAnimator.svelte.js'
    import { lastTurn } from '$lib/history/lastTurn.js'
    import { armiesLine, facingOf, headingOf } from '$lib/board/facing.js'
    import LookImage from './LookImage.svelte'

    const session = getGameSession()

    // The plinth's sides under each style's ground: earth, black marble.
    const FACE_COLORS: Record<BoardStyle, [string, string]> = {
        trident: ['#4e3d2a', '#261d14'],
        throne: ['#2a2627', '#0f0d0e']
    }
    const animator = new BoardAnimator(session)

    const view = $derived(session.view)
    const board = $derived(session.gameState.board)
    const geometry = $derived(view.geometry)
    const topLook = $derived(boardTopLook(view, session.boardStyle, LOOK_URLS))
    const topUrl = $derived(LOOK_URLS[topLook])
    // A picture drawn as the tilted view sees it, which has a straight-down one for the flat
    // view, reaches up past the board's top for the ground that stands above it.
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
    const faceColors = $derived(FACE_COLORS[session.boardStyle])
    const pillar = $derived(pillarKind(session.boardStyle))
    const sheet = $derived(LOOK_SHEETS[lookSheetOf(view.shape, view.flat)])
    // The kings tipped by a knock, which only a standing board shows.
    const tipSheet: LookSheet | undefined = $derived(
        view.flat ? undefined : LOOK_SHEETS[tipSheetOf(view.shape)]
    )
    // The board on show and the pieces first, then the board's shadow and the tipped kings at low
    // priority: a king knocked before they are ready only tips sideways.
    const loadLooks: Attachment = () => {
        void Promise.all([decodeImage(topUrl), decodeImage(sheet.url)]).then(() => {
            void decodeImage(shadowUrl, 'low')
            if (tipSheet !== undefined) void decodeImage(tipSheet.url, 'low')
        })
    }
    const boardReady = $derived(isDecoded(topUrl) && isDecoded(sheet.url))

    // The shadow's picture is the board's outline with a cell of room round it, lying on the
    // table under the plinth.
    const shadowBox = $derived({
        x: view.top.x - CELL,
        y: view.top.y - CELL * view.tilt + (view.flat ? 0 : view.lift(BOARD_DEPTH)),
        width: view.top.width + 2 * CELL,
        height: view.top.height + 2 * CELL * view.tilt
    })

    // Everything standing on the board, far ones first so nearer ones stand in front; whatever is
    // on the move at the depth it has reached.
    type Thing =
        | { kind: 'piece'; key: string; piece: Piece; cell: Cell }
        | { kind: 'pillar'; key: string; pillar?: Pillar; cell: Cell }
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
                cell: pillar.cell
            })),
            ...[...geometry.fixedPillars].map((cell): Standing => ({
                kind: 'pillar',
                key: `fixed-${cell}`,
                cell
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
    // Far ones first. A king's antlers or crest reach out over its neighbours, so it goes after
    // those beside it in its row, which would otherwise cover them from the right; seen from
    // straight above, where nothing stands in front of anything else, it goes after all of them.
    function drawnBefore(a: Standing, b: Standing): number {
        const kingFirst = Number(isKing(a)) - Number(isKing(b))
        if (view.flat && kingFirst !== 0) return kingFirst
        const nearer = depthOf(a) - depthOf(b)
        const sameRow = Math.abs(nearer) < ROW_DEPTH / 2
        return sameRow && kingFirst !== 0 ? kingFirst : nearer
    }

    const recent = $derived(lastTurn(session.actions.slice(0, session.gameState.actionCount)))

    // The last turn: where the piece or pillar now stands, and in dashes where it stood, in the
    // colour of the side that moved, as the choices are in the colour of the side to move.
    const recentIsDragon = $derived(
        recent.playerId !== undefined && session.sideOf(recent.playerId) === Color.Black
    )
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
    // The fittings and pennants are in the colours of the side to move.
    const moverPlayerId = $derived(session.gameState.turnManager.currentTurn()?.playerId)
    const moverIsDragon = $derived(
        moverPlayerId !== undefined && session.sideOf(moverPlayerId) === Color.Black
    )
    const chosenCells = $derived(chosenCell === undefined ? [] : [chosenCell])
    // The rings' studs point to each neighbouring cell, one of them along the line the armies
    // first face each other on.
    const armies = $derived(armiesLine(view))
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
            return { cell: hovered, look: pillarLook(view.flat, pillar) }
        }
        return undefined
    })

    const clickable = $derived(
        new Set<Cell>([...movableCells, ...pushableCells, ...stops, ...session.pushTargets])
    )

    // The cell the keyboard is on, outlined on the board under what stands there: the target
    // areas lie over everything, and their own outline would cross the pieces. A target taken
    // away as its choice goes may leave without a blur, so only one still there is outlined.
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

    // A piece faces the way it last moved, or across at the other side before it has, turning as
    // it sets off.
    // The dust a skid kicks up: earth off the Trident's tracks, pale stone dust off the throne
    // room's floor.
    const groundDust = $derived(
        session.boardStyle === 'trident' ? ['#c8b28a', '#b59c74'] : ['#dcd8cf', '#c4bfb4']
    )

    // A blow's dust: pale against the Trident's grass, a darker stone grey that shows on the
    // throne room's pale floor.
    const poofDust = $derived(session.boardStyle === 'trident' ? '#d8d2c4' : '#8f8a80')

    function facingOfPiece(piece: Piece): number {
        return (
            animator.turning.get(pieceKey(piece)) ??
            facingOf(view, board.sideOf(piece.id), animator.moves.get(piece.id))
        )
    }

    // The game numbers each side's pieces in turn, its king first.
    function lookOfPiece(piece: Piece, heading = facingOfPiece(piece)): string {
        const place = piece.id % board.piecesPerSide
        return pieceLook(board.sideOf(piece.id), place, view.flat, heading)
    }

    type Shown = { look: string; sheet: LookSheet }

    // A piece as it stands: a king knocked shows the look drawn tipped nearest to how far he has
    // gone.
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

    // A tap on anything that cannot be chosen lets go of the chosen piece; Undo lets go from the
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

    // A helm's shadow is spread to its broad foot; a pillar's keeps to its narrower one.
    const shadowR = { piece: 0.5 * CELL, pillar: 0.34 * CELL }
</script>

<!-- A drop of spray or a puff of dust, placed by its pose as it flies. -->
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

<!-- A fitting in relief, lit as the board is from its upper left: its shadow cast down and to the
     right, its edges lit on the far and left sides and shaded on the near and right, its face
     flat. `lift` raises it further off the floor. -->
{#snippet relief(d: string, kind: 'line' | 'solid', lift = 1)}
    <path {d} class="cast {kind}" transform="translate({1.2 * lift} {1.8 * lift})"></path>
    <path {d} class="shade {kind}" transform="translate(0.6 0.9)"></path>
    <path {d} class="light {kind}" transform="translate(-0.6 -0.9)"></path>
    <path {d} class="face {kind}"></path>
{/snippet}

<!-- A pennant on a pin, stuck in a cell where the chosen piece may stop, in its side's colours:
     the pin's shadow falls away from the sun, and the cloth folds once as it hangs. -->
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
                    <LookImage look={pillarLook(view.flat, pillar)} {sheet} />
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
            <radialGradient id="kv-flare">
                <stop offset="0" stop-color="#ffe9a8" stop-opacity="0.9"></stop>
                <stop offset="0.45" stop-color="#e8b84a" stop-opacity="0.45"></stop>
                <stop offset="1" stop-color="#e8b84a" stop-opacity="0"></stop>
            </radialGradient>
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

            <!-- The last turn: a band of shadow under each line, as under the choices' rings. -->
            <g class="last-turn" class:dragon={recentIsDragon}>
                <path d={recentFrom} class="recent from fill"></path>
                <path d={recentFromDashes} class="recent from under"></path>
                <path d={recentFromDashes} class="recent from over"></path>
                <path d={recentFromDashes} class="recent from lit"></path>
                <path d={recentTo} class="recent to under"></path>
                <path d={recentTo} class="recent to over"></path>
                <path d={recentTo} class="recent to lit"></path>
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

            <!-- Choices lie on the board under the pieces, as fittings set into it in the colours of
                 the side to move: a ring studded at its four points round each piece or pillar
                 that may move, a plate under the one chosen, and a chevron where a pillar may go.
                 Where a chosen piece may stop, a pennant stands among the pieces. -->
            <g class="marks" class:dragon={moverIsDragon}>
                <!-- Once a piece is chosen, the rings round the others fall back. -->
                <g class="mark" class:dim={chosenCell !== undefined} {@attach animator.markSet}>
                    {@render relief(ellipsesPath(view, choiceCells, 0.42), 'line')}
                    {@render relief(
                        studsPath(view, choiceCells, 0.42, 0.075, armies, studs),
                        'solid'
                    )}
                </g>
                <!-- The chosen piece stands raised on a plate of the same metal. -->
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
                    {@render relief(chevronsPath(view, pushSteps, 0.2), 'solid')}
                </g>
            </g>

            <path d={keyedPath} class="keyed under"></path>
            <path d={keyedPath} class="keyed over"></path>

            <!-- What a slide throws up that falls behind the piece. -->
            {#each animator.particles as particle (particle.key)}
                {#if particle.layer === 'behind'}
                    {@render thrown(particle)}
                {/if}
            {/each}

            {#each standing as item (item.key)}
                {#if item.kind === 'pennant'}
                    {@render pennant(item.cell)}
                {:else}
                    {@render thing(item)}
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

            <!-- What a slide throws up in front of the piece, and above everything the valley's
                 flare. -->
            {#each animator.particles as particle (particle.key)}
                {#if particle.layer === 'front'}
                    {@render thrown(particle)}
                {/if}
            {/each}
            {#if animator.crowning}
                {@const at = view.centre(geometry.valley)}
                <g transform="translate({round(at.x)} {round(at.y)})" class="piece">
                    <g {@attach animator.flare} opacity="0">
                        <ellipse rx={1.1 * CELL} ry={1.1 * CELL * view.tilt} fill="url(#kv-flare)"
                        ></ellipse>
                    </g>
                </g>
            {/if}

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

    /* The last turn, as heavy as the choices' rings: where the piece now stands tinted and
       ringed, where it stood ringed in dashes and tinted more lightly. */
    .recent {
        stroke-linejoin: round;
    }

    /* The Dragon's red would sink into the throne room's red tiles, so a pale line runs down
       the middle of it, as the light catches the edge of its rings. */
    .last-turn.dragon {
        --kv-recent: #e2402f;
    }

    .recent.lit {
        display: none;
    }

    .last-turn.dragon .recent.lit {
        display: inline;
        fill: none;
        stroke: #ff8a78;
        stroke-width: 0.4;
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

    /* The fittings are gilt for the Stag and crimson enamel for the Dragon, as the pieces' trim.
       Each is its face, the light on its far and left edges, the shade on its near and right
       ones, and its shadow on the floor. */
    .marks {
        --face: #d0a33e;
        --lit: #fbe6a6;
        --shaded: #523809;
    }

    .marks.dragon {
        --face: #b5262b;
        --lit: #ff8a78;
        --shaded: #3d0709;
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

    /* The chosen piece's plate is dished under it. */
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
