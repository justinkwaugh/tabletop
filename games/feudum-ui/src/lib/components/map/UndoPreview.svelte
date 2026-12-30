<script lang="ts">
    import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
    import { pieceKey } from '$lib/model/mapView.js'
    import { PickedRise } from '$lib/model/pickLook.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { PawnSize, RoutePaths, routeD } from '$lib/utils/boardGeometry.js'
    import PieceArt from './PieceArt.svelte'

    let {
        paintOf,
        chrome = PlainChrome
    }: {
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
    } = $props()

    const RingRadius = PawnSize / 2 + 6
    const Faint = 0.6

    let roads = $derived(
        (chrome.undoes?.roads ?? []).flatMap((road) => {
            const path = RoutePaths.get(road)
            return path ? [{ road, d: routeD(path) }] : []
        })
    )
</script>

{#if chrome.undoes}
    <g pointer-events="none" aria-hidden="true" data-undo-preview>
        {#each roads as { road, d }, index (index)}
            <path
                {d}
                fill="none"
                stroke="var(--feudum-pick-core)"
                stroke-width="5"
                stroke-dasharray="12 9"
                data-undo-road={road}
            ></path>
        {/each}
        {#each chrome.undoes.pieces as { piece, at, raised } (pieceKey(piece))}
            <g transform="translate({at.x} {at.y})" data-undo-piece={pieceKey(piece)}>
                <g opacity={Faint} transform={raised ? `translate(0 ${-PickedRise})` : undefined}>
                    <PieceArt {piece} {paintOf} />
                </g>
                <circle
                    r={RingRadius}
                    fill="none"
                    stroke="var(--feudum-pick-core)"
                    stroke-width="4"
                    stroke-dasharray="7 6"
                ></circle>
            </g>
        {/each}
    </g>
{/if}
