<script lang="ts">
    import type { Square, TileColor } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LABEL_SIZE } from '$lib/board/view.js'
    import {
        bridgeFaces,
        bridgeShadow,
        tileShadow,
        tileShape,
        tileTopPath,
        type BridgeFace
    } from '$lib/board/pieces.js'
    import { boardShapes } from '$lib/board/boardShapes.js'

    const session = getGameSession()

    const view = $derived(session.view)
    const board = $derived(session.gameState.board)
    const grid = $derived(board.grid)
    const shapes = $derived(boardShapes(view))

    let hovered: string | undefined = $state()

    type TileItem = {
        kind: 'tile'
        key: string
        square: string
        at: Square
        color: TileColor
        ghost: boolean
        depth: number
    }
    type BridgeItem = {
        kind: 'bridge'
        key: string
        faces: BridgeFace[]
        ghost: boolean
        depth: number
    }

    const tiles: TileItem[] = $derived(
        board.tiles.map((tile) => {
            const at = grid.squareOf(tile.square)
            return {
                kind: 'tile',
                key: `tile-${tile.id}`,
                square: tile.square,
                at,
                color: tile.color,
                ghost: false,
                depth: view.depthOf(at)
            }
        })
    )

    function bridgeItem(key: string, from: string, to: string, ghost: boolean): BridgeItem {
        const a = grid.squareOf(from)
        const b = grid.squareOf(to)
        return {
            kind: 'bridge',
            key,
            faces: bridgeFaces(view, a, b),
            ghost,
            // After both its tiles, before the next row nearer you.
            depth: Math.max(view.depthOf(a), view.depthOf(b)) + 1
        }
    }

    const bridges: BridgeItem[] = $derived(
        board.bridges.map((bridge) =>
            bridgeItem(`bridge-${bridge.id}`, bridge.ends[0], bridge.ends[1], false)
        )
    )

    // A tile shown where the pointer would place one, or a bridge where it would build one.
    const ghost: TileItem | BridgeItem | undefined = $derived.by(() => {
        if (hovered === undefined || session.updatingVisibleState) return undefined
        const color = session.myColor
        if (session.placeable.has(hovered) && color !== undefined) {
            const at = grid.squareOf(hovered)
            return {
                kind: 'tile',
                key: 'ghost-tile',
                square: hovered,
                at,
                color,
                ghost: true,
                depth: view.depthOf(at)
            }
        }
        const from = session.bridgeFrom
        if (from !== undefined && session.bridgeEnds.has(hovered)) {
            return bridgeItem('ghost-bridge', from, hovered, true)
        }
        return undefined
    })

    const items = $derived(
        [...tiles, ...bridges, ...(ghost ? [ghost] : [])].sort((a, b) => a.depth - b.depth)
    )

    // Water a tile of yours may not go on, while you are placing.
    const closed: string[] = $derived(
        session.canPlace
            ? grid.squares.filter(
                  (square) => !session.placeable.has(square) && board.tileAt(square) === undefined
              )
            : []
    )

    // How each tile is marked while bridges are being chosen.
    function markOf(square: string): 'chosen' | 'end' | 'start' | 'faded' | undefined {
        const from = session.bridgeFrom
        if (from !== undefined) {
            if (square === from) return 'chosen'
            if (session.bridgeEnds.has(square)) return 'end'
            return session.bridgeStarts.has(square) ? 'faded' : undefined
        }
        return session.bridgeStarts.has(square) ? 'start' : undefined
    }

    type Target = { square: string; d: string; depth: number; label: string; tile: boolean }

    const targets: Target[] = $derived.by(() => {
        const list: Target[] = []
        for (const square of session.placeable) {
            const at = grid.squareOf(square)
            list.push({
                square,
                d: tileShape(view, at, 0).top,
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
                d: tileShape(view, at).outline,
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

    function onKey(event: KeyboardEvent, target: Target) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            choose(target)
        }
    }

    // A tap on anything that cannot be chosen lets go of the chosen tile; Undo does the same
    // from the keyboard.
    function tapOff(event: MouseEvent) {
        if (event.target instanceof Element && event.target.closest('.target')) return
        session.letGo()
    }

    function stone(shade: number): string {
        const [r, g, b] = [199, 192, 178].map((c) => Math.round(c * shade))
        return `rgb(${r} ${g} ${b})`
    }
</script>

<div class="tap-off" role="presentation" onclick={tapOff}>
    <svg
        class="ponte-board"
        viewBox={view.viewBox}
        width={view.frame.width}
        height={view.frame.height}
        role="group"
        aria-label="Ponte del Diavolo board"
    >
        {#if !view.flat}
            <path d={shapes.shadow} class="table-shadow"></path>
        {/if}
        <path d={shapes.water} class="water"></path>
        <path d={shapes.grid} class="grid-line"></path>
        {#each closed as square (square)}
            <path d={tileShape(view, grid.squareOf(square), 0).top} class="closed"></path>
        {/each}
        <!-- Shadows on the water, which show how high each piece stands. -->
        <g class="cast">
            {#each tiles as tile (tile.key)}
                <path d={tileShadow(view, tile.at)}></path>
            {/each}
            {#each board.bridges as bridge (bridge.id)}
                <path
                    d={bridgeShadow(
                        view,
                        grid.squareOf(bridge.ends[0]),
                        grid.squareOf(bridge.ends[1])
                    )}
                ></path>
            {/each}
        </g>
        {#each shapes.behind as part, index (index)}
            <path d={part.d} class="rim {part.kind}"></path>
        {/each}

        {#each items as item (item.key)}
            {#if item.kind === 'tile'}
                {@const shape = tileShape(view, item.at)}
                {@const mark = item.ghost ? undefined : markOf(item.square)}
                <g class="tile {item.color}" class:ghost={item.ghost}>
                    <path d={shape.outline} class="edge"></path>
                    {#if shape.front}
                        <path d={shape.front} class="front"></path>
                    {/if}
                    <path d={shape.top} class="top"></path>
                    {#if mark}
                        {@const d = tileTopPath(view, item.at, 0.2)}
                        <g class="mark {mark}">
                            <path {d} class="band"></path>
                            <path {d} class="line"></path>
                        </g>
                    {/if}
                </g>
            {:else}
                <g class="bridge" class:ghost={item.ghost}>
                    {#each item.faces as face, index (index)}
                        <path d={face.d} fill={stone(face.shade)} stroke={stone(face.shade)}></path>
                        {#if face.joint}
                            <path d={face.joint} class="joint"></path>
                        {/if}
                    {/each}
                </g>
            {/if}
        {/each}

        {#each shapes.inFront as part, index (index)}
            <path d={part.d} class="rim {part.kind}"></path>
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

    .water {
        fill: var(--ponte-water);
    }

    .grid-line {
        fill: none;
        stroke: var(--ponte-water-line);
        stroke-width: 1.3;
    }

    .cast path {
        fill: var(--ponte-cast);
    }

    .closed {
        fill: var(--ponte-water-closed);
    }

    .rim.top {
        fill: var(--ponte-rim);
        fill-rule: evenodd;
    }

    .rim.wall {
        fill: var(--ponte-rim-wall);
    }

    .rim.front {
        fill: var(--ponte-rim-front);
    }

    .tile .edge {
        stroke-width: 1.2;
        stroke-linejoin: round;
    }

    .tile.white .top {
        fill: var(--ponte-light-top);
    }

    .tile.white .front {
        fill: var(--ponte-light-front);
    }

    .tile.white .edge {
        fill: var(--ponte-light-front);
        stroke: var(--ponte-light-edge);
    }

    .tile.red .top {
        fill: var(--ponte-dark-top);
    }

    .tile.red .front {
        fill: var(--ponte-dark-front);
    }

    .tile.red .edge {
        fill: var(--ponte-dark-front);
        stroke: var(--ponte-dark-edge);
    }

    .ghost {
        opacity: 0.55;
    }

    .bridge path {
        stroke-width: 0.4;
        stroke-linejoin: round;
    }

    .bridge .joint {
        fill: none;
        stroke: var(--ponte-bridge-joint);
        stroke-width: 0.7;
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

    .mark.start .band,
    .mark.end .band {
        stroke-dasharray: 5.5 3.5;
        stroke-linecap: square;
        stroke-width: 3.6;
    }

    .mark.start .line,
    .mark.end .line {
        stroke-dasharray: 5.5 3.5;
    }

    .mark.faded {
        opacity: 0.4;
    }

    .mark.faded .band,
    .mark.faded .line {
        stroke-dasharray: 5.5 3.5;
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

    .target:focus-visible {
        stroke: var(--ponte-mark);
        stroke-width: 2;
    }
</style>
