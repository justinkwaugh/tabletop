<script lang="ts">
    import type { Stone } from '@tabletop/game-of-y'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { boardView, LABEL_SIZE, planOf, STONE_RADIUS } from '$lib/board/geometry.js'
    import { edgeLook, shadowLook, stoneBox, stoneLook, woodLook } from '$lib/board/looks.js'
    import { shadowBox } from '$lib/board/boardShadow.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { domeHeight, domeRing } from '$lib/board/stoneShape.js'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { keepStonesDecoded } from '$lib/board/decodedStones.js'
    import { stoneOffsets } from '$lib/board/jitter.js'
    import { stoneKey } from '$lib/board/stoneKey.js'
    import { layTable } from './tableView.js'

    const session = getGameSession()

    // Seen from the near side of the table in perspective, or flat from straight above.
    const shape = $derived(session.gameState.board.shape)
    const layout = $derived(boardView(shape, session.topDownView))
    // A hex board drawn as hexagons, or as lines joining the cells' centres like Kadon's board.
    const cells = $derived(session.hexCells && session.isHexBoard)
    // The lines as printed, 1.3 units wide in plan, and the lacquer's shadow and highlight a
    // little wider than the line, its sheen a thin streak.
    const LINE_WIDTH = 1.3
    const ink = $derived(layout.printed(LINE_WIDTH, cells))
    const relief = $derived({
        shadow: layout.printed(LINE_WIDTH * 1.5, cells),
        light: layout.printed(LINE_WIDTH * 1.06, cells),
        sheen: layout.printed(LINE_WIDTH * 0.27, cells)
    })

    const animator = new BoardAnimator(session)

    // How far a loose stone may sit off its point, seen from above, whatever the lines round it.
    const LOOSE_REACH = 12

    const offsets = $derived(
        session.looseStones ? stoneOffsets(shape, animator.stones, LOOSE_REACH) : new Map()
    )

    // Where a stone rests on screen: on its point, or a little off it when stones lie loose.
    function restingAt(stone: Stone) {
        const offset = offsets.get(stoneKey(stone))
        if (!offset) return layout.center(stone.point)
        const at = planOf(shape, stone.point)
        return layout.project({ x: at.x + offset.x, y: at.y + offset.y })
    }

    // Back to front, so a nearer stone covers the one behind it; each as large as its distance
    // from the eye shows it.
    const stones = $derived(
        animator.stones
            .map((stone) => {
                const at = restingAt(stone)
                return { stone, at, scale: layout.scaleAt(at.y) }
            })
            .toSorted((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    )

    const look = $derived(stoneBox(layout.tilt))
    const wood = $derived(layout.woodBox)
    const shadow = $derived(shadowBox(layout))
    // Rings painted on the stone's top dome, following its curve: a band 0.15 of the radius wide
    // round a line 0.48 out; the winning chain's cyan band lies on a wider dark one.
    const RING_LINE = STONE_RADIUS * 0.48
    const RING_HALF = STONE_RADIUS * 0.075
    const RING_MIDDLE = $derived(-domeHeight(RING_LINE) * layout.rise)
    const LAST_RING = $derived(domeRing(RING_LINE - RING_HALF, RING_LINE + RING_HALF, layout.tilt))
    const WON_RING = $derived({
        under: domeRing(RING_LINE - RING_HALF * 1.5, RING_LINE + RING_HALF * 1.5, layout.tilt),
        over: domeRing(RING_LINE - RING_HALF, RING_LINE + RING_HALF, layout.tilt)
    })

    let hovered: string | undefined = $state()
    const hoverColor = $derived(session.myPlayer ? session.colorOf(session.myPlayer.id) : undefined)

    function onPointerEnter(event: PointerEvent, point: string) {
        // A tap fires enter and leave round its click; only a real pointer hovers.
        if (event.pointerType === 'touch') return
        hovered = point
    }

    function onKey(event: KeyboardEvent, point: string) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            place(point)
        }
    }

    // The faint stone under the pointer goes as the real one drops in.
    function place(point: string) {
        hovered = undefined
        session.placeStone(point)
    }
</script>

{#snippet stoneDrawing(stone: Stone, ghost: boolean)}
    <g {@attach ghost ? undefined : animator.stone(stoneKey(stone), 'shadow')}>
        <ellipse
            cx="3"
            cy="3"
            rx={STONE_RADIUS + 3}
            ry={(STONE_RADIUS + 3) * layout.tilt}
            fill="url(#y-stone-shadow)"
        ></ellipse>
    </g>
    <g {@attach ghost ? undefined : animator.stone(stoneKey(stone), 'body')}>
        <image
            href={LOOK_URLS[stoneLook(stone.color, layout.flat)]}
            x={look.x}
            y={look.y}
            width={look.width}
            height={look.height}
        ></image>
        {#if !ghost}
            {@const ring = animator.rings.get(stoneKey(stone))}
            {#if ring}
                <!-- Scaled about the ring's middle as it grows in and shrinks away. -->
                <g transform="translate(0 {RING_MIDDLE})">
                    <g {@attach animator.ring(stoneKey(stone))}>
                        <g transform="translate(0 {-RING_MIDDLE})" class="mark {ring}">
                            {#if ring === 'won'}
                                <path d={WON_RING.under} class="under"></path>
                                <path d={WON_RING.over} class="over"></path>
                            {:else}
                                <!-- The latest stone carries a ring in the other stone's colour. -->
                                <path d={LAST_RING} class="on-{stone.color}"></path>
                            {/if}
                        </g>
                    </g>
                </g>
            {/if}
        {/if}
    </g>
{/snippet}

<svg
    class="y-board"
    viewBox={layout.viewBox}
    width={layout.frame.width}
    height={layout.frame.height}
    role="group"
    aria-label="Game of Y board"
    {@attach animator.attach}
    {@attach keepStonesDecoded}
    {@attach layTable(() => layout)}
>
    <defs>
        <clipPath id="y-wood-clip">
            <path d={layout.outline}></path>
        </clipPath>
        <clipPath id="y-slab-clip">
            <path d={layout.slab}></path>
        </clipPath>
        <!-- Soft shadows as gradients rather than a blur filter: WebKit leaves the pixels of a
             removed piece under a filter on screen until something else repaints there. -->
        <radialGradient id="y-stone-shadow">
            <stop offset="0.55" stop-color="#2a1a08" stop-opacity="0.42"></stop>
            <stop offset="1" stop-color="#2a1a08" stop-opacity="0"></stop>
        </radialGradient>
        <!-- The edge lit from the left, turning into shade towards the right. -->
        <linearGradient id="y-edge-light" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#fff" stop-opacity="0.16"></stop>
            <stop offset="0.45" stop-color="#fff" stop-opacity="0"></stop>
            <stop offset="1" stop-color="#2a1404" stop-opacity="0.22"></stop>
        </linearGradient>
    </defs>

    <!-- The board's shadow on the table, pre-rendered (board/boardShadow.ts). -->
    <image
        href={LOOK_URLS[shadowLook(shape, layout.flat)]}
        x={shadow.x}
        y={shadow.y}
        width={shadow.width}
        height={shadow.height}
        preserveAspectRatio="none"
        class="board-shadow"
    ></image>
    {#if !layout.flat}
        <image
            href={LOOK_URLS[edgeLook(shape)]}
            x={layout.edgeBox.x}
            y={layout.edgeBox.y}
            width={layout.edgeBox.width}
            height={layout.edgeBox.height}
            clip-path="url(#y-slab-clip)"
            preserveAspectRatio="none"
            class="wood"
        ></image>
        <path d={layout.slab} fill="url(#y-edge-light)" class="wood"></path>
    {/if}
    <image
        href={LOOK_URLS[woodLook(shape, layout.flat)]}
        x={wood.x}
        y={wood.y}
        width={wood.width}
        height={wood.height}
        clip-path="url(#y-wood-clip)"
        preserveAspectRatio="none"
        class="wood"
    ></image>
    <path d={layout.outline} class="rim"></path>
    <!-- Printed on the wood, so a line across the view shows thinner and a far one smaller. -->
    <!-- Lacquered lines standing a little proud of the wood: a shadow on the near side, a
    highlight on the far side, a faint sheen along the top. The shadow and highlight stay on the
    wood: past its edge they would fall on the table. -->
    <g clip-path="url(#y-wood-clip)" class="lines">
        <path d={relief.shadow} transform="translate(0.4 0.8)" class="relief-shadow"></path>
        <path d={relief.light} transform="translate(-0.25 -0.6)" class="relief-light"></path>
    </g>
    <path d={ink} class="lines ink"></path>
    <path d={relief.sheen} transform="translate(0 -0.3)" class="lines sheen"></path>

    <!-- Labels are printed on the wood too: foreshortened with it, and smaller further off. -->
    {#if session.showCoordinates}
        {#each cells ? layout.cellLabels : layout.labels as label (label.key)}
            {@const scale = layout.scaleAt(label.at.y)}
            <text
                transform="translate({label.at.x} {label.at.y}) scale({scale} {scale *
                    layout.tilt})"
                dy={LABEL_SIZE * 0.35}
                class="coordinate-label">{label.text}</text
            >
        {/each}
    {/if}

    {#each stones as { stone, at, scale } (stoneKey(stone))}
        <g transform="translate({at.x} {at.y}) scale({scale})" class="stone">
            {@render stoneDrawing(stone, false)}
        </g>
    {/each}

    {#if hovered && hoverColor && session.placeable.has(hovered) && !session.updatingVisibleState}
        {@const at = layout.center(hovered)}
        <g transform="translate({at.x} {at.y}) scale({layout.scaleAt(at.y)})" class="ghost">
            {@render stoneDrawing({ id: -1, point: hovered, color: hoverColor }, true)}
        </g>
    {/if}

    <g class="targets">
        {#each layout.points as point (point)}
            {#if session.placeable.has(point)}
                {@const at = layout.center(point)}
                <ellipse
                    cx={at.x}
                    cy={at.y}
                    rx={STONE_RADIUS * layout.scaleAt(at.y)}
                    ry={STONE_RADIUS * layout.tilt * layout.scaleAt(at.y)}
                    class="target"
                    role="button"
                    tabindex="0"
                    aria-label="place on {point}"
                    onclick={() => place(point)}
                    onkeydown={(event) => onKey(event, point)}
                    onpointerenter={(event) => onPointerEnter(event, point)}
                    onpointerleave={() => (hovered = undefined)}
                ></ellipse>
            {/if}
        {/each}
    </g>
</svg>

<style>
    .y-board {
        overflow: visible;
        user-select: none;
    }

    .board-shadow,
    .wood,
    .rim,
    .lines,
    .stone,
    .ghost {
        pointer-events: none;
    }

    /* The crisp arris round the top catching the light. */
    .rim {
        fill: none;
        stroke: #f6deaa;
        stroke-opacity: 0.7;
        stroke-width: 1;
    }

    /* Near-black lacquer, with a shadow, a highlight and a sheen in their own colours. */
    .ink {
        fill: var(--y-line);
    }

    .relief-shadow {
        fill: #2a1404;
        fill-opacity: 0.35;
    }

    .relief-light {
        fill: #fff3da;
        fill-opacity: 0.6;
    }

    .sheen {
        fill: #6a5d4e;
        fill-opacity: 0.55;
    }

    /* Centred by `dy` on the alphabetic baseline, and spaced in user units: WebKit misplaces a
       central baseline and Safari em lengths under the board's zoom. */
    /* Printed on the rim of the board, in a dark ink sunk a little into the wood. */
    .coordinate-label {
        fill: var(--y-label);
        fill-opacity: 0.82;
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0.68px;
        text-anchor: middle;
        pointer-events: none;
    }

    .ghost {
        opacity: 0.5;
    }

    /* The winning chain's rings are two-tone, a dark band under a bright core. */
    .mark {
        pointer-events: none;
        fill-rule: evenodd;
    }

    .mark .on-black {
        fill: #f1eee7;
    }

    .mark .on-white {
        fill: #1b1b1d;
    }

    .mark.won .under {
        fill: rgb(0 0 0 / 0.8);
    }

    .mark.won .over {
        fill: var(--y-mark);
    }

    .target {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .target:focus-visible {
        stroke: var(--y-mark);
        stroke-width: 1.6;
    }
</style>
