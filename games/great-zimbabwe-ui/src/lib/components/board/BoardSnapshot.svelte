<script lang="ts">
    import { GodId, type CellId, type HydratedZimbabweGameState } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanPieces, monumentStacks, shadeAround } from '$lib/utils/boardPieces.js'
    import { boxOf } from '$lib/utils/geometry.js'
    import { pieceColors } from '$lib/utils/palette.js'
    import { ROUTE_EASE, easedPath, type RouteLines } from '$lib/utils/routeLines.js'
    import { boardSize } from './Board.svelte'
    import CraftsmanTile from './CraftsmanTile.svelte'
    import Ground from './Ground.svelte'
    import MonumentPiece from './MonumentPiece.svelte'
    import UsedMarks from './UsedMarks.svelte'

    // The map of a state that is not the one on the table, still, with `pieces` picked out and
    // everything else dimmed. `lines` are a good's way across it, drawn over the dimming.
    let {
        state: gameState,
        pieces,
        lines,
        label
    }: {
        state: HydratedZimbabweGameState
        pieces: CellId[][]
        lines?: RouteLines
        label: string
    } = $props()

    const session = getGameSession()
    const size = $derived(boardSize(gameState.players.length))
    const colorsOf = (playerId: string) => pieceColors(session.colors.getPlayerColor(playerId))

    const craftsmen = $derived(craftsmanPieces(gameState, colorsOf))
    const boxes = $derived(pieces.map((cells) => boxOf(cells)))
    const picked = $derived(new Set(pieces.filter((cells) => cells.length === 1).flat()))
    const monuments = $derived(
        monumentStacks(gameState, colorsOf).map((monument) => ({
            ...monument,
            picked: picked.has(monument.cell)
        }))
    )
    const twice = $derived(
        session.myPlayerId !== undefined && gameState.adores(session.myPlayerId, GodId.Atete)
    )
    const dim = $derived(shadeAround(size, boxes))
    const routes = $derived({
        drawn: (lines?.drawn ?? []).map((line) => easedPath(line, ROUTE_EASE)),
        carried: (lines?.carried ?? []).map((line) => easedPath(line, ROUTE_EASE))
    })
</script>

{#snippet stack(monument: (typeof monuments)[number])}
    <MonumentPiece
        x={monument.centre.x}
        y={monument.centre.y}
        level={monument.level}
        colors={monument.colors}
        guest={monument.guest}
    />
{/snippet}

<svg viewBox="0 0 {size.width} {size.height}" role="img" aria-label={label}>
    <Ground state={gameState} />
    {#each craftsmen as craftsman (craftsman.id)}
        <CraftsmanTile {craftsman} />
    {/each}
    {#each monuments as monument (monument.cell)}
        {#if !monument.picked}{@render stack(monument)}{/if}
    {/each}
    <UsedMarks state={gameState} {twice} />
    <path class="gz-shade" d={dim} fill-rule="evenodd"></path>
    {#each boxes as box, index (index)}
        <rect
            class="picked"
            x={box.x + 2}
            y={box.y + 2}
            width={box.width - 4}
            height={box.height - 4}
        ></rect>
    {/each}
    {#each routes.drawn as d, index (index)}
        <path class="gz-route casing" {d}></path>
        <path class="gz-route drawn" {d}></path>
    {/each}
    {#each routes.carried as d, index (index)}
        <path class="gz-route casing" {d}></path>
        <path class="gz-route carried" {d}></path>
    {/each}
    {#each monuments as monument (monument.cell)}
        {#if monument.picked}{@render stack(monument)}{/if}
    {/each}
</svg>

<style>
    svg {
        display: block;
        width: 100%;
        height: 100%;
        background: var(--gz-char);
    }
    .picked {
        fill: none;
        stroke: var(--gz-bone);
        stroke-width: 6;
    }
</style>
