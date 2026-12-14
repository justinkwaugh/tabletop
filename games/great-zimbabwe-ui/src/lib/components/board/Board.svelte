<script lang="ts" module>
    import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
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
    import { SQUARE, boxOf, grow, squareCentre, squareOrigin } from '$lib/utils/geometry.js'
    import { craftsmenInReach } from '$lib/utils/monumentReach.js'
    import { SKRANJI_SHIFT, pieceColors } from '$lib/utils/palette.js'
    import { craftsmanPart, resourcePart } from '$lib/utils/ritualPlan.js'
    import { ROUTE_EASE, easedPath, routeLines } from '$lib/utils/routeLines.js'
    import CraftsmanTile from './CraftsmanTile.svelte'
    import Ground from './Ground.svelte'
    import MonumentPiece from './MonumentPiece.svelte'
    import Placed from './Placed.svelte'
    import UsedMarks from './UsedMarks.svelte'

    const RAISE_REACH = 4
    const HUB_TAG = { height: 50, fontSize: 38, letter: 19, padding: 24 }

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

    // The hover is held with the squares that were on offer when the mouse came there, so it
    // ends when they change, though a square taken from under a resting mouse sends no leave.
    let pointed: { cell: CellId; sites: ReadonlySet<CellId> } | undefined = $state.raw()
    const pointedSite = $derived(
        pointed !== undefined &&
            pointed.sites === session.siteCells &&
            pointed.sites.has(pointed.cell) &&
            !animator.presenting &&
            (firstMonuments || session.tool === Tool.Monument)
            ? pointed.cell
            : undefined
    )

    function point(cell: CellId, event: PointerEvent) {
        if (event.pointerType === 'touch') return
        if (pointed?.cell !== cell || pointed.sites !== session.siteCells) {
            pointed = { cell, sites: session.siteCells }
        }
    }

    function hubTag(tile: BoundingBox, hubs: number) {
        const words = hubs === 1 ? '1 hub' : `${hubs} hubs`
        const width = HUB_TAG.padding + words.length * HUB_TAG.letter
        const centre = tile.x + tile.width / 2
        return {
            words,
            box: {
                x: centre - width / 2,
                y: tile.y - HUB_TAG.height / 2,
                width,
                height: HUB_TAG.height
            },
            centre,
            baseline: tile.y + HUB_TAG.fontSize * SKRANJI_SHIFT
        }
    }

    const inReach = $derived.by(() => {
        if (pointedSite === undefined) return []
        const tiles = new Map(craftsmen.map((craftsman) => [craftsman.id, craftsman.box]))
        return craftsmenInReach(session.gameState, session.table, pointedSite).flatMap(
            ({ craftsmanId, hubs }) => {
                const tile = tiles.get(craftsmanId)
                if (!tile) return []
                return [
                    {
                        id: craftsmanId,
                        frame: grow(tile, 4),
                        tag: hubs > 0 ? hubTag(tile, hubs) : undefined
                    }
                ]
            }
        )
    })

    // What the player has in hand lies over its site, so it goes as the step it became is shown.
    const placement = $derived.by(() => {
        const held = animator.presenting ? undefined : session.placement
        return held
            ? { box: boxOf(held.cells), href: craftsmanArt(held.type, held.turned) }
            : undefined
    })
    const reached = $derived(animator.presenting ? [] : (session.placement?.reached ?? []))
    const workedInRituals = $derived(
        animator.presenting ? [] : (session.placement?.workedInRituals ?? [])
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

{#snippet cased(box: BoundingBox, rx: number, kind = '')}
    {#each ['casing', 'line'] as layer (layer)}
        <rect class="{kind} {layer}" x={box.x} y={box.y} width={box.width} height={box.height} {rx}
        ></rect>
    {/each}
{/snippet}

<svg
    class="board"
    viewBox="0 0 {size.width} {size.height}"
    width={size.width}
    height={size.height}
    data-testid="gz-board"
    {@attach animator.attach}
>
    <Ground state={gameState} motionOf={(key) => animator.piece(key)} />

    {#if pointedSite !== undefined}
        {@const origin = squareOrigin(pointedSite)}
        <rect
            class="pointed"
            data-testid="gz-pointed-site"
            x={origin.x + 3}
            y={origin.y + 3}
            width={SQUARE - 6}
            height={SQUARE - 6}
            rx="9"
        ></rect>
    {/if}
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
                {@render cased(
                    grow(craftsman.box, -5),
                    9,
                    craftsman.avoided ? 'choice avoided' : 'choice'
                )}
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
            {@render cased(
                grow(boxOf([monument.cell]), RAISE_REACH),
                12,
                monument.chosen ? 'ready raise chosen' : 'ready raise'
            )}
        {:else if monument.blocked || monument.addable}
            {@render cased(
                grow(boxOf([monument.cell]), -1),
                12,
                monument.blocked ? 'choice avoided' : 'choice'
            )}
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

    {#each inReach as craftsman (craftsman.id)}
        <g class="in-reach" data-testid="gz-in-reach-{craftsman.id}">
            {@render cased(craftsman.frame, 9)}
        </g>
    {/each}
    {#each inReach as craftsman (craftsman.id)}
        {#if craftsman.tag}
            {@const tag = craftsman.tag}
            <g class="hubs" data-testid="gz-hubs-{craftsman.id}">
                <rect
                    x={tag.box.x}
                    y={tag.box.y}
                    width={tag.box.width}
                    height={tag.box.height}
                    rx="7"
                ></rect>
                <text x={tag.centre} y={tag.baseline} font-size={HUB_TAG.fontSize}>{tag.words}</text
                >
            </g>
        {/if}
    {/each}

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

    {#each workedInRituals as cell (cell)}
        <g class="reached ritual-only" data-testid="gz-ritual-only-{cell}">
            {@render cased(grow(boxOf([cell]), -3), 9)}
        </g>
    {/each}
    {#each reached as resource (resource.cell)}
        <g class="reached" class:shared={resource.shared}>
            {@render cased(grow(boxOf([resource.cell]), -3), 9)}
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
            onpointermove={(event) => point(cell, event)}
            onpointerleave={() => (pointed = undefined)}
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
    .reached rect,
    .in-reach rect {
        fill: none;
    }
    .reached .casing,
    .in-reach .casing {
        stroke: #17110e;
        stroke-width: 14;
    }
    .reached .line,
    .in-reach .line {
        stroke: var(--gz-bone);
        stroke-width: 7;
    }
    .in-reach {
        pointer-events: none;
    }
    .reached.shared .casing {
        stroke-width: 9;
        opacity: 0.7;
    }
    .reached.shared .line {
        stroke-width: 3.5;
        opacity: 0.75;
    }
    .reached.ritual-only .casing {
        stroke-width: 7;
        opacity: 0.55;
    }
    .reached.ritual-only .line {
        stroke-width: 3;
        stroke-dasharray: 9 6;
    }
    .pointed {
        fill: var(--gz-ochre);
        stroke: #17110e;
        stroke-width: 3;
    }
    .hubs {
        pointer-events: none;
    }
    .hubs rect {
        fill: #17110e;
    }
    .hubs text {
        fill: var(--gz-bone);
        font-family: var(--gz-display);
        font-weight: 700;
        text-anchor: middle;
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
