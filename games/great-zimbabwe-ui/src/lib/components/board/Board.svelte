<script lang="ts" module>
    import type { RectangleDimensions } from '@tabletop/common'
    import { mapLayout } from '@tabletop/great-zimbabwe'
    import { MARGIN, TILE } from '$lib/utils/geometry.js'

    export function boardSize(playerCount: number): RectangleDimensions {
        const layout = mapLayout(playerCount)
        return {
            width: layout.columns * TILE + MARGIN * 2,
            height: layout.rows * TILE + MARGIN * 2
        }
    }
</script>

<script lang="ts">
    import { GodId, type CellId } from '@tabletop/great-zimbabwe'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import { craftsmanKey, discKey, monumentKey } from '$lib/animators/boardChange.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import { craftsmanArt } from '$lib/utils/art.js'
    import {
        craftsmanPieces,
        monumentStacks,
        shadeAround,
        stackBox
    } from '$lib/utils/boardPieces.js'
    import { SQUARE, boxOf, squareCentre, squareOrigin } from '$lib/utils/geometry.js'
    import { pieceColors } from '$lib/utils/palette.js'
    import { craftsmanPart, resourcePart } from '$lib/utils/ritualPlan.js'
    import { ROUTE_EASE, easedPath, routeLines } from '$lib/utils/routeLines.js'
    import CraftsmanTile from './CraftsmanTile.svelte'
    import Ground from './Ground.svelte'
    import MonumentPiece from './MonumentPiece.svelte'
    import Placed from './Placed.svelte'
    import UsedMarks from './UsedMarks.svelte'

    const RAISE_REACH = 4

    const session = getGameSession()
    const animator = new BoardAnimator(session)
    const gameState = $derived(animator.pieces)
    const size = $derived(boardSize(gameState.players.length))

    const colorsOf = (playerId: string) => pieceColors(session.colors.getPlayerColor(playerId))

    // Atete's player may use a resource twice, so for them each use is one stroke of the cross.
    const twice = $derived(
        session.myPlayerId !== undefined && gameState.adores(session.myPlayerId, GodId.Atete)
    )
    const ritual = $derived(session.ritual)
    // The plan a player looks at before their turn draws its rituals as one in hand is drawn.
    const plan = $derived(session.raisePlan?.rituals.length ? session.raisePlan : undefined)
    const planned = $derived(new Map(plan?.rituals.map((rite) => [rite.monumentCell, rite])))
    const leftOut = (part: string) => plan?.avoided.has(part) ?? false

    const craftsmen = $derived(
        craftsmanPieces(gameState, colorsOf).map((craftsman) => {
            const part = craftsmanPart(craftsman.id)
            return {
                ...craftsman,
                chosen: ritual?.chosen.has(part) ?? false,
                choice: ritual ? ritual.choices.has(part) : leftOut(part),
                avoided: ritual ? ritual.avoided.has(part) : leftOut(part)
            }
        })
    )

    const monuments = $derived(
        monumentStacks(gameState, colorsOf).map((monument) => {
            const rite = planned.get(monument.cell)
            return {
                ...monument,
                raisable:
                    (session.raisable.has(monument.cell) && session.tool === undefined) ||
                    session.sunCells.has(monument.cell),
                chosen:
                    ritual?.monumentCell === monument.cell ||
                    (rite !== undefined && rite.block === undefined),
                // A monument of the plan that is not raised with the others, and one the
                // player may add to a plan begun.
                blocked: rite?.block !== undefined,
                addable: plan !== undefined && !rite && session.planOpen.has(monument.cell)
            }
        })
    )

    const siteMarks = $derived(
        [...session.siteCells].map((cell) => ({ cell, centre: squareCentre(cell) }))
    )
    const rainEnds = $derived(
        [...session.rainEnds].map((cell) => ({ cell, centre: squareCentre(cell) }))
    )
    const firstMonuments = $derived(session.openStarts.length > 0)

    // What the player has in hand lies over its site, so it goes as the step it became is shown.
    const placement = $derived.by(() => {
        const held = animator.presenting ? undefined : session.placement
        return held
            ? { box: boxOf(held.cells), href: craftsmanArt(held.type, held.turned) }
            : undefined
    })
    const reached = $derived(
        (animator.presenting ? [] : (session.placement?.reached ?? [])).map((resource) => ({
            ...resource,
            origin: squareOrigin(resource.cell)
        }))
    )

    const heldCell = $derived(
        animator.presenting ? undefined : (session.shamanCell ?? session.rainCell)
    )

    const rites = $derived.by(() => {
        if (ritual)
            return [{ table: session.table, cell: ritual.monumentCell, goods: ritual.goods }]
        if (!plan) return []
        const { table } = plan
        return plan.rituals.map((rite) => ({ table, cell: rite.monumentCell, goods: rite.goods }))
    })

    const routes = $derived.by(() => {
        const lines = rites.map((rite) =>
            routeLines(rite.table, rite.cell, rite.goods, (craftsmanId) =>
                gameState.craftsman(craftsmanId)
            )
        )
        return {
            carried: lines.flatMap((each) =>
                each.carried.map((line) => easedPath(line, ROUTE_EASE))
            ),
            drawn: lines.flatMap((each) => each.drawn.map((line) => easedPath(line, ROUTE_EASE))),
            sources: lines.flatMap((each) =>
                each.sources.map((cell) => ({
                    cell,
                    centre: squareCentre(cell),
                    chosen: ritual?.chosen.has(resourcePart(cell)) ?? false
                }))
            )
        }
    })

    const resourceChoices = $derived(
        [...session.table.board.squares.values()]
            .filter((square) =>
                ritual
                    ? ritual.choices.has(resourcePart(square.cell))
                    : leftOut(resourcePart(square.cell))
            )
            .map((square) => ({
                cell: square.cell,
                centre: squareCentre(square.cell),
                avoided: ritual
                    ? ritual.avoided.has(resourcePart(square.cell))
                    : leftOut(resourcePart(square.cell))
            }))
    )

    const pressCells = $derived([...session.pressCells])
    // The pieces of the step History View shows, and the shade that leaves only them clear. A
    // monument's stack may stand taller than its square, so its clearing takes the whole stack.
    const trace = $derived(
        session.historyTrace.map((cells) => {
            const box = boxOf(cells)
            const monument =
                cells.length === 1
                    ? gameState.monuments.find((each) => each.cell === cells[0])
                    : undefined
            return {
                key: cells.join(),
                box,
                clear: monument ? stackBox(monument.cell, monument.level) : box
            }
        })
    )
    const shade = $derived(
        trace.length > 0
            ? shadeAround(
                  size,
                  trace.map((piece) => piece.clear)
              )
            : undefined
    )

    function pressLabel(cell: CellId): string {
        return `Square ${cell}`
    }

    const waterTool = $derived(session.tool === Tool.Rain)
</script>

<svg
    class="board"
    viewBox="0 0 {size.width} {size.height}"
    width={size.width}
    height={size.height}
    data-testid="gz-board"
    {@attach animator.attach}
>
    <Ground state={gameState} motionOf={(key) => animator.piece(key)} />

    {#each siteMarks as mark (mark.cell)}
        {#if firstMonuments}
            {@const origin = squareOrigin(mark.cell)}
            <rect
                class="ready casing"
                x={origin.x + 4}
                y={origin.y + 4}
                width={SQUARE - 8}
                height={SQUARE - 8}
                rx="9"
            ></rect>
            <rect
                class="ready open"
                x={origin.x + 4}
                y={origin.y + 4}
                width={SQUARE - 8}
                height={SQUARE - 8}
                rx="9"
            ></rect>
        {:else}
            <circle class="site" class:water={waterTool} cx={mark.centre.x} cy={mark.centre.y} r="9"
            ></circle>
        {/if}
    {/each}
    {#each rainEnds as mark (mark.cell)}
        <circle class="site water end" cx={mark.centre.x} cy={mark.centre.y} r="15"></circle>
    {/each}

    {#each craftsmen as craftsman (craftsman.id)}
        <Placed
            x={craftsman.box.x + craftsman.box.width / 2}
            y={craftsman.box.y + craftsman.box.height / 2}
            motion={animator.piece(craftsmanKey(craftsman.id))}
        >
            <CraftsmanTile {craftsman} />
            {#if craftsman.chosen}
                <rect
                    class="asked"
                    x={craftsman.box.x - 3}
                    y={craftsman.box.y - 3}
                    width={craftsman.box.width + 6}
                    height={craftsman.box.height + 6}
                ></rect>
            {:else if craftsman.choice}
                {#each ['casing', 'line'] as layer (layer)}
                    <rect
                        class="choice {layer}"
                        class:avoided={craftsman.avoided}
                        x={craftsman.box.x + 5}
                        y={craftsman.box.y + 5}
                        width={craftsman.box.width - 10}
                        height={craftsman.box.height - 10}
                        rx="9"
                    ></rect>
                {/each}
            {/if}
        </Placed>
    {/each}

    {#each routes.drawn as d, index (index)}
        <path class="gz-route casing" {d}></path>
        <path class="gz-route drawn" {d}></path>
    {/each}
    {#each routes.carried as d, index (index)}
        <path class="gz-route casing" {d}></path>
        <path class="gz-route carried" {d}></path>
    {/each}
    {#each routes.sources as source, index (index)}
        <circle
            class="source"
            class:chosen={source.chosen}
            cx={source.centre.x}
            cy={source.centre.y}
            r="37"
        ></circle>
    {/each}
    {#each resourceChoices as choice (choice.cell)}
        {#each ['casing', 'line'] as layer (layer)}
            <circle
                class="choice {layer}"
                class:avoided={choice.avoided}
                cx={choice.centre.x}
                cy={choice.centre.y}
                r="37"
            ></circle>
        {/each}
    {/each}

    {#each monuments as monument (monument.cell)}
        {#if monument.raisable || monument.chosen}
            {@const origin = squareOrigin(monument.cell)}
            {#each ['casing', 'line'] as layer (layer)}
                <rect
                    class="ready raise {layer}"
                    class:chosen={monument.chosen}
                    x={origin.x - RAISE_REACH}
                    y={origin.y - RAISE_REACH}
                    width={SQUARE + RAISE_REACH * 2}
                    height={SQUARE + RAISE_REACH * 2}
                    rx="12"
                ></rect>
            {/each}
        {:else if monument.blocked || monument.addable}
            {@const origin = squareOrigin(monument.cell)}
            {#each ['casing', 'line'] as layer (layer)}
                <rect
                    class="choice {layer}"
                    class:avoided={monument.blocked}
                    x={origin.x + 1}
                    y={origin.y + 1}
                    width={SQUARE - 2}
                    height={SQUARE - 2}
                    rx="12"
                ></rect>
            {/each}
        {/if}
        <g data-testid="gz-monument-{monument.cell}">
            <MonumentPiece
                x={monument.centre.x}
                y={monument.centre.y}
                level={monument.level}
                colors={monument.colors}
                guest={monument.guest}
                motion={animator.piece(monumentKey(monument.cell))}
                discMotion={(level) => animator.piece(discKey(monument.cell, level))}
            />
        </g>
    {/each}
    {#each monuments as monument (monument.cell)}
        {#if monument.raisable || monument.chosen}
            {@const origin = squareOrigin(monument.cell)}
            {@const cx = origin.x + SQUARE - 4}
            {@const cy = origin.y + 4}
            <g class="lift" class:chosen={monument.chosen}>
                <circle {cx} {cy} r="25"></circle>
                <path
                    d="M{cx - 11} {cy + 1} L{cx} {cy - 11} L{cx + 11} {cy + 1} M{cx} {cy -
                        10} V{cy + 13}"
                ></path>
            </g>
        {/if}
    {/each}

    <UsedMarks state={gameState} {twice} />

    {#if heldCell !== undefined}
        {@const origin = squareOrigin(heldCell)}
        <rect
            class="held"
            class:water={waterTool}
            x={origin.x + 3}
            y={origin.y + 3}
            width={SQUARE - 6}
            height={SQUARE - 6}
        ></rect>
    {/if}

    {#each reached as resource (resource.cell)}
        <g class="reached" class:shared={resource.shared}>
            {#each ['casing', 'line'] as layer (layer)}
                <rect
                    class={layer}
                    x={resource.origin.x + 3}
                    y={resource.origin.y + 3}
                    width={SQUARE - 6}
                    height={SQUARE - 6}
                    rx="9"
                ></rect>
            {/each}
        </g>
    {/each}

    {#if placement}
        <g class="placement">
            <image
                href={placement.href}
                x={placement.box.x + 2}
                y={placement.box.y + 2}
                width={placement.box.width - 4}
                height={placement.box.height - 4}
                preserveAspectRatio="none"
            ></image>
            <rect
                x={placement.box.x + 2}
                y={placement.box.y + 2}
                width={placement.box.width - 4}
                height={placement.box.height - 4}
            ></rect>
        </g>
    {/if}

    {#if shade}<path class="gz-shade" d={shade} fill-rule="evenodd"></path>{/if}
    {#each trace as piece (piece.key)}
        <rect
            class="trace"
            x={piece.box.x + 2}
            y={piece.box.y + 2}
            width={piece.box.width - 4}
            height={piece.box.height - 4}
        ></rect>
    {/each}

    {#each pressCells as cell (cell)}
        {@const origin = squareOrigin(cell)}
        <rect
            class="press"
            role="button"
            tabindex="-1"
            aria-label={pressLabel(cell)}
            data-testid="gz-press-{cell}"
            x={origin.x}
            y={origin.y}
            width={SQUARE}
            height={SQUARE}
            onclick={() => session.pressCell(cell)}
            onkeydown={(event) => {
                if (event.key === 'Enter') session.pressCell(cell)
            }}
        ></rect>
    {/each}
</svg>

<style>
    .board {
        display: block;
        background: var(--gz-char);
    }
    .site {
        fill: var(--gz-ochre);
        stroke: var(--gz-ochre-ink);
        stroke-width: 2.5;
    }
    .site.water {
        fill: var(--gz-water);
    }
    .site.water.end {
        fill: var(--gz-bone);
        stroke: var(--gz-water);
        stroke-width: 5;
    }
    .asked {
        fill: none;
        stroke: var(--gz-ochre);
        stroke-width: 6;
    }
    .choice {
        fill: none;
        pointer-events: none;
    }
    .choice.casing {
        stroke: #17110e;
        stroke-width: 11;
    }
    .choice.line {
        stroke: var(--gz-bone);
        stroke-width: 5;
        stroke-dasharray: 13 10;
    }
    .choice.line.avoided {
        stroke: var(--gz-oxblood);
    }
    /* A square the player may press for its monument: cased so it shows on any ground. */
    .ready {
        fill: var(--gz-ochre);
        stroke: var(--gz-ochre);
        stroke-width: 6;
    }
    .ready.casing {
        fill: none;
        stroke: #17110e;
        stroke-width: 12;
    }
    .ready.open {
        fill: rgb(224 166 58 / 0.3);
    }
    .ready.chosen {
        fill: var(--gz-bone);
        stroke: var(--gz-bone);
    }
    .ready.raise {
        stroke-width: 9;
    }
    .ready.raise.casing {
        fill: none;
        stroke: #17110e;
        stroke-width: 17;
    }
    .lift {
        pointer-events: none;
    }
    .lift circle {
        fill: #17110e;
        stroke: var(--gz-ochre);
        stroke-width: 4;
    }
    .lift path {
        fill: none;
        stroke: var(--gz-ochre);
        stroke-width: 7;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .lift.chosen circle,
    .lift.chosen path {
        stroke: var(--gz-bone);
    }
    .source {
        fill: none;
        stroke: var(--gz-bone);
        stroke-width: 6;
    }
    .source.chosen {
        stroke: var(--gz-ochre);
    }
    .held {
        fill: rgb(224 166 58 / 0.35);
        stroke: var(--gz-ochre);
        stroke-width: 6;
    }
    .held.water {
        fill: rgb(63 147 196 / 0.5);
        stroke: var(--gz-water);
    }
    .reached rect {
        fill: none;
    }
    .reached .casing {
        stroke: #17110e;
        stroke-width: 14;
    }
    .reached .line {
        stroke: var(--gz-bone);
        stroke-width: 7;
    }
    .reached.shared .casing {
        stroke-width: 9;
        opacity: 0.7;
    }
    .reached.shared .line {
        stroke-width: 3.5;
        opacity: 0.75;
    }
    .placement image {
        opacity: 0.92;
    }
    .placement rect {
        fill: none;
        stroke: var(--gz-bone);
        stroke-width: 6;
    }
    .trace {
        fill: none;
        stroke: var(--gz-bone);
        stroke-width: 6;
    }
    .press {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }
</style>
