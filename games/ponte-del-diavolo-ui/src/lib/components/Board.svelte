<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { LIGHT, type Square, type TileColor } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        LABEL_SIZE,
        TILE_HEIGHT,
        WATER_LEVEL,
        pathOf,
        viewBoxOf,
        type Point
    } from '$lib/board/view.js'
    import { tileTopPath } from '$lib/board/pieces.js'
    import { bridgeAt, bridgeSilhouette } from '$lib/board/bridgeSprite.js'
    import { bridgeKey, tileKey } from '$lib/board/pieceKeys.js'
    import type { BoardView, Box } from '$lib/board/view.js'
    import { SquareMemo } from '$lib/board/squareMemo.js'
    import {
        spriteAt,
        spriteName,
        meniscusAt,
        meniscusName,
        shadowOnTile,
        tileShadow,
        tileSlab,
        tileSilhouette,
        variantOf
    } from '$lib/board/tileSprite.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { boardShapes } from '$lib/board/boardShapes.js'
    import { topFilm } from '$lib/board/waterShapes.js'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { glowBox, tileGlowName } from '$lib/board/glow.js'
    import { scoringNetworks, type ScoringNetwork } from '$lib/board/scoringNetworks.js'

    const session = getGameSession()
    // The "+N" a move's points rise as, in board units.
    const GAIN_SIZE = 20
    const animator = new BoardAnimator(session)

    const view = $derived(session.view)
    // Room for the coordinates only while they show, so the board stands centred without them.
    const frame = $derived(view.frame(session.showCoordinates))
    const board = $derived(session.gameState.board)
    const grid = $derived(board.grid)
    const shapes = $derived(boardShapes(view))

    let hovered: string | undefined = $state()
    // The target the keyboard has focused: it carries a white ring and previews like a hover.
    let focused: string | undefined = $state()
    const pointed = $derived(hovered ?? focused)

    type TileItem = {
        kind: 'tile'
        id: number
        key: string
        square: string
        at: Square
        color: TileColor
        variant: number
        ghost: boolean
        depth: number
    }
    type BridgeItem = {
        kind: 'bridge'
        id: number
        key: string
        ends: [string, string]
        look: string
        glow: string
        box: Box
        shadow: string
        // Its shadow at the level of the tiles' tops, in convex pieces.
        onTops: Point[][]
        ghost: boolean
        depth: number
    }

    // A tile's or bridge's item stays the same object while the piece stays put in the same view,
    // so the keyed lists below work out no shape again for the pieces a move left alone.
    // Each piece is known by its key (board/pieceKeys.ts), which holds where it stands.
    type Kept<T> = { view: BoardView; item: T }
    let keptTiles = new Map<string, Kept<TileItem>>()
    let keptBridges = new Map<string, Kept<BridgeItem>>()

    const tiles: TileItem[] = $derived.by(() => {
        const kept = new Map<string, Kept<TileItem>>()
        const list = animator.tiles.map((tile) => {
            const key = tileKey(tile)
            const known = keptTiles.get(key)
            if (known !== undefined && known.view === view) {
                kept.set(key, known)
                return known.item
            }
            const at = grid.squareOf(tile.square)
            const item: TileItem = {
                kind: 'tile',
                id: tile.id,
                key,
                square: tile.square,
                at,
                color: tile.color,
                variant: variantOf(tile.id),
                ghost: false,
                depth: view.depthOf(at)
            }
            kept.set(key, { view, item })
            return item
        })
        keptTiles = kept
        return list
    })

    function bridgeItem(
        id: number,
        key: string,
        from: string,
        to: string,
        ghost: boolean
    ): BridgeItem {
        const a = grid.squareOf(from)
        const b = grid.squareOf(to)
        const { name, glow, box, shadow, onTops, beside } = bridgeAt(view, a, b)
        return {
            kind: 'bridge',
            id,
            key,
            ends: [from, to],
            look: name,
            glow,
            box,
            shadow,
            onTops,
            ghost,
            // After both its tiles and any beside its feet, before the next row nearer you.
            depth: Math.max(...[a, b, ...beside].map((square) => view.depthOf(square))) + 1
        }
    }

    const bridges: BridgeItem[] = $derived.by(() => {
        const kept = new Map<string, Kept<BridgeItem>>()
        const list = animator.bridges.map((bridge) => {
            const [from, to] = bridge.ends
            const key = bridgeKey(bridge)
            const known = keptBridges.get(key)
            if (known !== undefined && known.view === view) {
                kept.set(key, known)
                return known.item
            }
            const item = bridgeItem(bridge.id, key, from, to, false)
            kept.set(key, { view, item })
            return item
        })
        keptBridges = kept
        return list
    })

    // A tile shown where the pointer or the keyboard would place one, or a bridge where it would
    // build one.
    const ghost: TileItem | BridgeItem | undefined = $derived.by(() => {
        if (pointed === undefined || session.updatingVisibleState) return undefined
        const color = session.myColor
        if (session.placeable.has(pointed) && color !== undefined) {
            const at = grid.squareOf(pointed)
            return {
                kind: 'tile',
                id: -1,
                key: 'ghost-tile',
                square: pointed,
                at,
                color,
                // The look the tile placed here will have.
                variant: variantOf(board.tiles.length),
                ghost: true,
                depth: view.depthOf(at)
            }
        }
        const from = session.bridgeFrom
        if (from !== undefined && session.bridgeEnds.has(pointed)) {
            return bridgeItem(-1, 'ghost-bridge', from, pointed, true)
        }
        return undefined
    })

    // The bridges' shadows lying on each tile's top, by tile key.
    function shadowsOn(list: BridgeItem[]): Map<string, string> {
        const pieces = list.flatMap((bridge) => bridge.onTops)
        const bounds = pieces.map((piece) => {
            const xs = piece.map((p) => p.x)
            const ys = piece.map((p) => p.y)
            return {
                x0: Math.min(...xs),
                x1: Math.max(...xs),
                y0: Math.min(...ys),
                y1: Math.max(...ys)
            }
        })
        const shadows = new Map<string, string>()
        for (const tile of tiles) {
            const { x0, x1, y0, y1 } = topBounds.get(view, tile.at)
            const near = pieces.filter(
                (_, i) =>
                    bounds[i].x0 < x1 && bounds[i].x1 > x0 && bounds[i].y0 < y1 && bounds[i].y1 > y0
            )
            if (near.length === 0) continue
            const d = shadowOnTile(view, tile.at, near)
            if (d) shadows.set(tile.key, d)
        }
        return shadows
    }
    const shadowsOnTiles = $derived(
        shadowsOn(bridges.filter((bridge) => !animator.building.has(bridge.key)))
    )
    // The shadows on the tiles of the bridges dropping in or lifting off, which come and go
    // with them.
    const movingTops = $derived(
        new Map(
            bridges
                .filter((bridge) => animator.building.has(bridge.key))
                .flatMap((bridge) =>
                    [...shadowsOn([bridge])].map(
                        ([key, d]) => [key, { d, bridge: bridge.key }] as const
                    )
                )
        )
    )

    // The last turn's tiles glow gold, drawn just before the farthest of them, so no glow
    // covers another of the turn's tiles.
    // The turn the move playing ends glows as it plays (`lead`), fading in.
    type GlowItem = { kind: 'glow'; key: string; tiles: TileItem[]; depth: number; lead: boolean }
    function glowOf(squares: ReadonlySet<string>, lead: boolean): GlowItem[] {
        const last = tiles.filter((tile) => squares.has(tile.square))
        if (last.length === 0) return []
        return [
            {
                kind: 'glow',
                key: lead ? 'lead-glow' : 'last-glow',
                tiles: last,
                depth: Math.min(...last.map((tile) => tile.depth)) - 0.5,
                lead
            }
        ]
    }
    // At the end each scoring network shows its points; pointing at them lights the network and
    // fades the rest.
    // The animator shows them as the ending move finishes, ahead of the state.
    const networks = $derived.by(() => {
        if (animator.endingBoard !== undefined) return scoringNetworks(animator.endingBoard)
        return session.gameState.result === undefined ? [] : scoringNetworks(board)
    })
    const showsNetworkPoints = $derived(networks.length > 0)
    let hoveredNetwork: string | undefined = $state()
    let focusedNetwork: string | undefined = $state()
    // A tapped network stays lit until a tap off or the next position shown.
    let pinnedNetwork: string | undefined = $derived.by(() => {
        void session.gameState
        return undefined
    })
    // Not while the ending move still fades them in.
    const litNetwork = $derived(
        showsNetworkPoints && animator.endingBoard === undefined
            ? networks.find(
                  (network) => network.key === (hoveredNetwork ?? focusedNetwork ?? pinnedNetwork)
              )
            : undefined
    )

    // The outline of a bridge out of the lit network, worked out as it is first veiled.
    const bridgeVeils = new Map<string, { view: BoardView; d: string }>()
    function bridgeVeil(item: BridgeItem): string {
        const known = bridgeVeils.get(item.key)
        if (known !== undefined && known.view === view) return known.d
        const [a, b] = item.ends.map((end) => grid.squareOf(end))
        const d = bridgeSilhouette(view, a, b)
        bridgeVeils.set(item.key, { view, d })
        return d
    }

    function unlit(item: TileItem | BridgeItem): boolean {
        if (litNetwork === undefined || item.ghost) return false
        const { squares } = litNetwork
        if (item.kind === 'tile') return !squares.has(item.square)
        return !item.ends.every((end) => squares.has(end))
    }

    function networkLabel(network: ScoringNetwork): string {
        const side = network.color === LIGHT ? 'White' : 'Red'
        const islands = network.islands === 1 ? '1 island' : `${network.islands} islands`
        const points = network.points === 1 ? '1 point' : `${network.points} points`
        return `${side} network of ${islands}, ${points}`
    }

    function pinNetwork(key: string) {
        pinnedNetwork = pinnedNetwork === key ? undefined : key
    }

    function onNetworkKey(event: KeyboardEvent, key: string) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            pinNetwork(key)
        }
    }

    const glowing: GlowItem[] = $derived.by(() =>
        litNetwork ? glowOf(litNetwork.squares, false) : lastTurnGlow()
    )

    function lastTurnGlow(): GlowItem[] {
        return [
            ...glowOf(
                new Set(
                    [...lastSquares].filter((square) => !animator.leadGlow?.tiles.includes(square))
                ),
                false
            ),
            ...glowOf(new Set(animator.leadGlow?.tiles ?? []), true)
        ]
    }

    const items = $derived(
        [...tiles, ...bridges, ...(ghost ? [ghost] : []), ...glowing].sort(
            (a, b) => a.depth - b.depth
        )
    )

    // Water a tile of yours may not go on, while you are placing.
    const closed: string[] = $derived(
        session.canPlace
            ? grid.squares.filter(
                  (square) => !session.placeable.has(square) && board.tileAt(square) === undefined
              )
            : []
    )

    // Closed water is hatched with lines laid on the water, kept clear of the square's edges so
    // each patch belongs to its own square, in board units.
    const HATCH_INSET = 0.1
    const HATCH_SPACING = 0.16

    // Diagonal lines across a square at the water's level, HATCH_INSET inside its edges.
    function hatchOf(square: string): string {
        const { column, row } = grid.squareOf(square)
        const m = HATCH_INSET
        const at = (u: number, v: number) => view.at(column + u, row + v, WATER_LEVEL)
        const span = 1 - 2 * m
        const lines: string[] = []
        for (let k = -span + HATCH_SPACING / 2; k < span; k += HATCH_SPACING) {
            // The line u - v = k, where both lie within [m, 1 - m].
            const v0 = Math.max(m, m - k)
            const v1 = Math.min(1 - m, 1 - m - k)
            if (v1 - v0 < 0.02) continue
            const a = at(v0 + k, v0)
            const b = at(v1 + k, v1)
            lines.push(`M${a.x},${a.y}L${b.x},${b.y}`)
        }
        return lines.join('')
    }

    // Every closed square's hatching as one path: it comes back after each placement and Undo.
    const hatching = $derived(closed.map(hatchOf).join(''))

    // A choice mark on a tile's top: brackets at its corners while it may be chosen, a frame near
    // its edge once it is, in board units.
    const MARK_INSET = 0.11
    const MARK_ARM = 0.2

    function markPath(at: Square, mark: string): string {
        if (mark === 'chosen') return tileTopPath(view, at, MARK_INSET)
        const top = (u: number, v: number) => view.at(at.column + u, at.row + v, TILE_HEIGHT)
        const m = MARK_INSET
        return [
            [m, m, 1, 1],
            [1 - m, m, -1, 1],
            [1 - m, 1 - m, -1, -1],
            [m, 1 - m, 1, -1]
        ]
            .map(([u, v, du, dv]) => {
                const a = top(u + du * MARK_ARM, v)
                const b = top(u, v)
                const c = top(u, v + dv * MARK_ARM)
                return `M${a.x},${a.y}L${b.x},${b.y}L${c.x},${c.y}`
            })
            .join('')
    }

    // The last turn's tiles, or its bridge, glowing gold so the move just made is easy to find.
    // While a presentation plays, the last turn is the one its last step finished.
    const lastSquares = $derived(new Set(animator.reachedTurn?.tiles ?? session.turnMarks.tiles))
    const lastBridgeKey = $derived.by(() => {
        const reached = animator.reachedTurn
        if (reached !== undefined) {
            return reached.bridge
        }
        const ends = session.turnMarks.bridge
        if (ends === undefined) return undefined
        const bridge = animator.bridges.find(
            (b) =>
                (b.ends[0] === ends[0] && b.ends[1] === ends[1]) ||
                (b.ends[0] === ends[1] && b.ends[1] === ends[0])
        )
        return bridge ? bridgeKey(bridge) : undefined
    })

    // The last turn's bridge glows once it stands, or a bridge built as it drops.
    function glows(item: BridgeItem): boolean {
        if (item.ghost) return false
        if (litNetwork) return !unlit(item)
        if (leads(item)) return true
        return item.key === lastBridgeKey && !animator.building.has(item.key)
    }

    function leads(item: BridgeItem): boolean {
        return item.key === animator.leadGlow?.bridge
    }

    // How each tile is marked while bridges are being chosen.
    function markOf(square: string): 'chosen' | 'end' | 'start' | 'faded' | undefined {
        // A bridge sent goes up with no marks round its ends.
        if (session.updatingVisibleState) return undefined
        const from = session.bridgeFrom
        if (from !== undefined) {
            if (square === from) return 'chosen'
            if (session.bridgeEnds.has(square)) return 'end'
            return session.bridgeStarts.has(square) ? 'faded' : undefined
        }
        return session.bridgeStarts.has(square) ? 'start' : undefined
    }

    type MarkKind = NonNullable<ReturnType<typeof markOf>>

    // The marks of each kind as one path, since they come back at every turn's start. No two
    // tiles' marks meet, so drawing all the bands before all the lines changes nothing.
    const markPaths: { kind: MarkKind; d: string }[] = $derived.by(() => {
        const parts = new Map<MarkKind, string[]>()
        for (const tile of tiles) {
            const kind = markOf(tile.square)
            if (kind === undefined) continue
            const list = parts.get(kind) ?? []
            list.push(markPath(tile.at, kind))
            parts.set(kind, list)
        }
        return [...parts].map(([kind, list]) => ({ kind, d: list.join('') }))
    })

    // The tap areas' outlines and the tiles' tops' bounds, kept per square and view.
    const waterTargets = new SquareMemo((view, at) =>
        pathOf(view.squareCorners(at, 0, WATER_LEVEL))
    )
    const tileTargets = new SquareMemo(tileSilhouette)
    const topBounds = new SquareMemo((view, at) => {
        const corners = view.squareCorners(at, 0, TILE_HEIGHT)
        const xs = corners.map((p) => p.x)
        const ys = corners.map((p) => p.y)
        return {
            x0: Math.min(...xs),
            x1: Math.max(...xs),
            y0: Math.min(...ys),
            y1: Math.max(...ys)
        }
    })

    type Target = { square: string; d: string; depth: number; label: string; tile: boolean }

    const targets: Target[] = $derived.by(() => {
        const list: Target[] = []
        for (const square of session.placeable) {
            const at = grid.squareOf(square)
            list.push({
                square,
                // The water square the eye aims at, not the top a tile placed there would have.
                d: waterTargets.get(view, at),
                depth: view.depthOf(at),
                label: `place a tile on ${square}`,
                tile: false
            })
        }
        for (const tile of board.tiles) {
            const mark = markOf(tile.square)
            if (mark === undefined) continue
            const at = grid.squareOf(tile.square)
            list.push({
                square: tile.square,
                d: tileTargets.get(view, at),
                depth: view.depthOf(at),
                label:
                    mark === 'end'
                        ? `bridge to ${tile.square}`
                        : mark === 'chosen'
                          ? `let go of ${tile.square}`
                          : `build a bridge from ${tile.square}`,
                tile: true
            })
        }
        return list.sort((a, b) => a.depth - b.depth)
    })

    function onPointerEnter(event: PointerEvent, square: string) {
        // A tap fires enter and leave round its click; only a real pointer hovers.
        if (event.pointerType === 'touch') return
        hovered = square
    }

    function choose(target: Target) {
        hovered = undefined
        if (target.tile) session.chooseTile(target.square)
        else session.placeTile(target.square)
    }

    // A target taken away while focused fires no blur, so it lets go of its ring itself.
    function forgetFocusOnRemoval(square: string) {
        return (node: Element) => () => {
            // A target that only changed its label stays on the page, and stays focused.
            queueMicrotask(() => {
                if (focused === square && !node.isConnected) focused = undefined
            })
        }
    }

    function onKey(event: KeyboardEvent, target: Target) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            choose(target)
        }
    }

    // A tap on anything that cannot be chosen lets go of the chosen tile; Undo does the same
    // from the keyboard.
    function tapOff(event: MouseEvent) {
        if (event.target instanceof Element && event.target.closest('.target, .network-label')) {
            return
        }
        pinnedNetwork = undefined
        session.letGo()
    }
</script>

<div class="tap-off" role="presentation" onclick={tapOff}>
    <svg
        class="ponte-board"
        viewBox={viewBoxOf(frame)}
        width={frame.width}
        height={frame.height}
        role="group"
        aria-label="Ponte del Diavolo board"
        {@attach animator.attach}
    >
        {#if !view.flat}
            <path d={shapes.shadow} class="table-shadow"></path>
        {/if}
        {#each shapes.under as part, index (index)}
            <image
                class="board-look"
                href={LOOK_URLS[part.name]}
                width={part.width}
                height={part.height}
                preserveAspectRatio="none"
                transform={part.transform}
            ></image>
        {/each}
        <image
            class="board-look"
            href={LOOK_URLS[shapes.water.name]}
            width={shapes.water.width}
            height={shapes.water.height}
            preserveAspectRatio="none"
            transform={shapes.water.transform}
        ></image>
        <path d={shapes.grid} class="grid-line"></path>
        {#if hatching}
            <path d={hatching} class="closed-hatch"></path>
        {/if}
        <path d={shapes.wallShadow} class="wall-shadow"></path>
        <!-- Shadows on the water, which show how high each piece stands. -->
        <g class="cast">
            {#each tiles as tile (tile.key)}
                <path d={tileShadow(view, tile.at)} {@attach animator.part(tile.key, 'shadow')}
                ></path>
            {/each}
            {#each bridges as bridge (bridge.key)}
                <path d={bridge.shadow} {@attach animator.bridgePart(bridge.key, 'shadow')}></path>
            {/each}
        </g>
        <!-- The water's shine round every tile's foot. -->
        {#each tiles as tile (tile.key)}
            {@const box = meniscusAt(view, tile.at)}
            <image
                class="board-look meniscus"
                href={LOOK_URLS[meniscusName(view)]}
                x={box.x}
                y={box.y}
                width={box.width}
                height={box.height}
                {@attach animator.part(tile.key, 'meniscus')}
            ></image>
        {/each}
        <!-- Foam and a ripple round the tiles rising or sinking and just risen, the ripple a
             light crest with a darker trough inside it. -->
        {#each tiles as tile (tile.key)}
            {#if animator.wet(tile.key)}
                <path class="foam" {@attach animator.part(tile.key, 'foam')}></path>
                <path class="trough" {@attach animator.part(tile.key, 'trough')}></path>
                <path class="crest" {@attach animator.part(tile.key, 'crest')}></path>
            {/if}
        {/each}
        {#each shapes.behind as part, index (index)}
            <image
                class="board-look"
                href={LOOK_URLS[part.name]}
                width={part.width}
                height={part.height}
                preserveAspectRatio="none"
                transform={part.transform}
            ></image>
        {/each}

        {#each items as item (item.key)}
            {#if item.kind === 'glow'}
                {#each item.tiles as tile (tile.key)}
                    {@const box = glowBox(spriteAt(view, tile.at))}
                    <image
                        class="glow"
                        href={LOOK_URLS[tileGlowName(view)]}
                        x={box.x}
                        y={box.y}
                        width={box.width}
                        height={box.height}
                        {@attach item.lead ? animator.glowPart : undefined}
                    ></image>
                {/each}
            {:else if item.kind === 'tile'}
                {@const box = spriteAt(view, item.at)}
                {@const look = spriteName(item.color, item.variant, view)}
                {#if animator.moving.has(item.key)}
                    <!-- A tile rising or sinking: the part above the water whole, the part below
                         seen dimly through it, and the water running off its top and sides. -->
                    {@const clip = `ponte-above-${item.key}`}
                    {@const below = `ponte-below-${item.key}`}
                    <g class="tile">
                        <clipPath id={clip}>
                            <path {@attach animator.part(item.key, 'clip')}></path>
                        </clipPath>
                        <clipPath id={below}>
                            <path d={tileSlab(view, item.at, 0, WATER_LEVEL)}></path>
                        </clipPath>
                        <g clip-path="url(#{below})">
                            <image
                                href={LOOK_URLS[look]}
                                x={box.x}
                                y={box.y}
                                width={box.width}
                                height={box.height}
                                {@attach animator.part(item.key, 'under')}
                            ></image>
                        </g>
                        <g clip-path="url(#{clip})">
                            <g {@attach animator.part(item.key, 'body')}>
                                <image
                                    href={LOOK_URLS[look]}
                                    x={box.x}
                                    y={box.y}
                                    width={box.width}
                                    height={box.height}
                                ></image>
                                <radialGradient id="ponte-film-{item.key}" r="0.72">
                                    <stop
                                        class="film-stop"
                                        stop-opacity="0"
                                        {@attach animator.part(item.key, 'dry-stop')}
                                    ></stop>
                                    <stop
                                        class="film-stop"
                                        {@attach animator.part(item.key, 'wet-stop')}
                                    ></stop>
                                </radialGradient>
                                <path d={topFilm(view, item.at)} fill="url(#ponte-film-{item.key})"
                                ></path>
                            </g>
                        </g>
                        <path class="fall" {@attach animator.part(item.key, 'fall')}></path>
                        <path class="lip" {@attach animator.part(item.key, 'lip')}></path>
                    </g>
                {:else}
                    <g class="tile" class:ghost={item.ghost}>
                        <image
                            href={LOOK_URLS[look]}
                            data-look={look}
                            x={box.x}
                            y={box.y}
                            width={box.width}
                            height={box.height}
                        ></image>
                        {#if shadowsOnTiles.has(item.key)}
                            <path d={shadowsOnTiles.get(item.key)} class="cast-on-tile"></path>
                        {/if}
                        {#if movingTops.has(item.key)}
                            {@const moving = movingTops.get(item.key)!}
                            <path
                                d={moving.d}
                                class="cast-on-tile"
                                {@attach animator.bridgePart(moving.bridge, `tops-${item.key}`)}
                            ></path>
                        {/if}
                        {#if unlit(item)}
                            <path d={tileTargets.get(view, item.at)} class="veil"></path>
                        {/if}
                    </g>
                {/if}
            {:else}
                <g class="bridge" class:ghost={item.ghost}>
                    {#if glows(item)}
                        {@const box = glowBox(item.box)}
                        <image
                            class="glow"
                            href={LOOK_URLS[item.glow]}
                            x={box.x}
                            y={box.y}
                            width={box.width}
                            height={box.height}
                            {@attach leads(item) ? animator.glowPart : undefined}
                        ></image>
                    {/if}
                    <!-- Wrapped so a bridge built can drop in and lift off. -->
                    <g {@attach item.ghost ? undefined : animator.bridgePart(item.key, 'body')}>
                        <image
                            href={LOOK_URLS[item.look]}
                            data-look={item.look}
                            x={item.box.x}
                            y={item.box.y}
                            width={item.box.width}
                            height={item.box.height}
                        ></image>
                    </g>
                    {#if unlit(item)}
                        <path d={bridgeVeil(item)} class="veil over-water"></path>
                    {/if}
                </g>
            {/if}
        {/each}

        <!-- The near strip of coping and the board's near side, over the pieces. -->
        {#each shapes.inFront as part, index (index)}
            {#if part.clip}
                <clipPath id="ponte-near-{index}"><path d={part.clip}></path></clipPath>
            {/if}
            <g clip-path={part.clip ? `url(#ponte-near-${index})` : undefined}>
                <image
                    class="board-look"
                    href={LOOK_URLS[part.name]}
                    width={part.width}
                    height={part.height}
                    preserveAspectRatio="none"
                    transform={part.transform}
                ></image>
            </g>
        {/each}

        <!-- Points a move has just gained, rising from where it scored. -->
        {#each animator.gains as gain (gain.key)}
            <g transform="translate({gain.x} {gain.y})" class="gain">
                <g {@attach animator.gain(gain.key)} opacity="0">
                    <text dy={GAIN_SIZE * 0.35} font-size={GAIN_SIZE}>+{gain.points}</text>
                </g>
            </g>
        {/each}

        {#if showsNetworkPoints}
            <g class="network-points">
                {#each networks as network (network.key)}
                    {@const at = view.at(
                        network.labelAt.column + 0.5,
                        network.labelAt.row + 0.5,
                        TILE_HEIGHT
                    )}
                    <g
                        class="network-label"
                        transform="translate({at.x} {at.y})"
                        {@attach animator.networkPart}
                        role="button"
                        tabindex="0"
                        aria-label={networkLabel(network)}
                        aria-pressed={pinnedNetwork === network.key}
                        onclick={() => pinNetwork(network.key)}
                        onkeydown={(event) => onNetworkKey(event, network.key)}
                        onpointerenter={(event) => {
                            if (event.pointerType !== 'touch') hoveredNetwork = network.key
                        }}
                        onpointerleave={() => (hoveredNetwork = undefined)}
                        onfocus={(event) => {
                            if (event.currentTarget.matches(':focus-visible')) {
                                focusedNetwork = network.key
                            }
                        }}
                        onblur={() => (focusedNetwork = undefined)}
                    >
                        <circle r={GAIN_SIZE} class="network-hit"></circle>
                        <text dy={GAIN_SIZE * 0.35} font-size={GAIN_SIZE}>{network.points}</text>
                    </g>
                {/each}
            </g>
        {/if}

        <!-- Choice marks over everything, so no bridge beside a tile hides its mark. -->
        {#each markPaths as mark (mark.kind)}
            <g class="mark {mark.kind}" class:on-light={session.myColor === LIGHT}>
                <path d={mark.d} class="band"></path>
                <path d={mark.d} class="line"></path>
            </g>
        {/each}

        {#each targets as target (target.square)}
            {#if target.square === focused}
                <g class="focus-ring">
                    <path d={target.d} class="band"></path>
                    <path d={target.d} class="line"></path>
                </g>
            {/if}
        {/each}

        {#if session.showCoordinates}
            {#each view.labels as label (label.key)}
                <text x={label.at.x} y={label.at.y} dy={LABEL_SIZE * 0.35} class="coordinate-label"
                    >{label.text}</text
                >
            {/each}
        {/if}

        <g class="targets">
            {#each targets as target (target.square)}
                <path
                    d={target.d}
                    class="target"
                    role="button"
                    tabindex="0"
                    aria-label={target.label}
                    onclick={() => choose(target)}
                    onkeydown={(event) => onKey(event, target)}
                    onpointerenter={(event) => onPointerEnter(event, target.square)}
                    onpointerleave={() => (hovered = undefined)}
                    onfocus={(event) => {
                        if (event.currentTarget.matches(':focus-visible')) focused = target.square
                    }}
                    onblur={() => (focused = undefined)}
                    {@attach forgetFocusOnRemoval(target.square)}
                ></path>
            {/each}
        </g>
    </svg>
</div>

<style>
    .tap-off {
        display: contents;
    }

    .ponte-board {
        overflow: visible;
        user-select: none;
    }

    .ponte-board path:not(.target),
    .ponte-board text {
        pointer-events: none;
    }

    .table-shadow {
        fill: var(--ponte-board-shadow);
    }

    .wall-shadow {
        fill: var(--ponte-cast);
        fill-rule: evenodd;
    }

    .grid-line {
        fill: none;
        stroke: var(--ponte-water-line);
        stroke-width: 1;
        stroke-opacity: 0.5;
    }

    .cast path {
        fill: var(--ponte-cast);
    }

    .cast-on-tile {
        fill: var(--ponte-cast-on-tile);
    }

    .closed-hatch {
        fill: none;
        stroke: var(--ponte-closed-hatch);
        stroke-width: 1.6;
        stroke-linecap: round;
    }

    .board-look,
    .tile image {
        pointer-events: none;
    }

    .ghost {
        opacity: 0.55;
    }

    /* A piece out of the lit network fades towards the lagoon under a veil of its water, drawn
       over it, as at 0.4 opacity: no group opacity, which a phone draws offscreen for each piece.
       A tile fades to the paler water round its foot, a bridge to the open water under it. */
    .veil {
        fill: rgb(164 193 194);
        fill-opacity: 0.6;
        pointer-events: none;
    }

    .veil.over-water {
        fill: rgb(134 184 177);
    }

    /* The water round a rising tile, after the lagoon's shallow and deep tones. */
    .crest {
        fill: none;
        stroke: rgb(236 250 246);
        stroke-width: 1.3;
    }

    .trough {
        fill: none;
        stroke: rgb(40 92 88);
        stroke-width: 1.3;
    }

    .foam {
        fill: rgb(236 250 246);
    }

    .film-stop {
        stop-color: #a8d2c8;
    }

    .fall {
        fill: rgb(200 232 226);
    }

    .lip {
        fill: none;
        stroke: rgb(240 252 248);
        stroke-linecap: round;
    }

    .bridge image {
        pointer-events: none;
    }

    .mark .band {
        fill: none;
        stroke: rgb(0 0 0 / 0.8);
        stroke-width: 4;
        stroke-linejoin: round;
    }

    .mark .line {
        fill: none;
        stroke: var(--ponte-mark);
        stroke-width: 2;
        stroke-linejoin: round;
    }

    .mark .band,
    .mark .line {
        stroke-linecap: round;
    }

    .glow {
        pointer-events: none;
    }

    /* Green as the history's gains, on a pale halo that shows on water and both tiles. */
    .gain {
        pointer-events: none;
    }

    .network-label {
        outline: none;
        cursor: pointer;
    }

    .network-hit {
        fill: transparent;
    }

    .gain text,
    .network-label text {
        fill: var(--ponte-gain);
        stroke: #fffdf6;
        stroke-width: 4;
        stroke-linejoin: round;
        paint-order: stroke;
        font-weight: 800;
        text-anchor: middle;
    }

    /* A faded mark is drawn in solid colours, the band and line as they would look at 0.4 opacity
       over the tiles of the side choosing: no group opacity over the board, which a phone draws
       offscreen. */
    .mark.faded .band {
        stroke: #7a493b;
    }

    .mark.faded .line {
        stroke: #92a09a;
    }

    .mark.faded.on-light .band {
        stroke: #9e9c94;
    }

    .mark.faded.on-light .line {
        stroke: #b1e9e9;
    }

    /* Centred by `dy` on the alphabetic baseline, and spaced in user units: WebKit misplaces a
       central baseline and Safari em lengths under the board's zoom. */
    .coordinate-label {
        fill: var(--ponte-label);
        font-size: 15px;
        font-weight: 600;
        letter-spacing: 0.6px;
        text-anchor: middle;
    }

    .target {
        fill: transparent;
        outline: none;
        cursor: pointer;
    }

    .focus-ring path {
        fill: none;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .focus-ring .band {
        stroke: rgb(0 0 0 / 0.7);
        stroke-width: 4.5;
    }

    .focus-ring .line {
        stroke: white;
        stroke-width: 2;
    }
</style>
