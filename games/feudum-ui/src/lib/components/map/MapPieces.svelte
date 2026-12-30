<script lang="ts">
    import { Spaces, type HydratedFeudumGameState, type Space } from '@tabletop/feudum'
    import {
        PlainChrome,
        dimmedWithRest,
        pickLookOf,
        pieceDimmed,
        type BoardChrome
    } from '$lib/model/boardChrome.js'
    import { monsterTarget, pawnTarget, roleOf, type BoardTarget } from '$lib/model/boardOffer.js'
    import { pieceKey, type MapPiece } from '$lib/model/mapView.js'
    import { pawnPlace } from '$lib/model/cardFlows.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { askAgainPresses, PieceFrame, shownOn } from '$lib/model/spaceChips.js'
    import { spaceGeometry } from '$lib/utils/boardGeometry.js'
    import BoardPiece from './BoardPiece.svelte'
    import CountChip from './CountChip.svelte'
    import { getMapCopy } from './mapCopy.js'
    import PickChrome from './PickChrome.svelte'
    import PickMotion from './PickMotion.svelte'
    import PieceArt from './PieceArt.svelte'

    /** R-4.1, R-4.2.2, R-4.2.4 */
    let {
        state,
        paintOf,
        chrome = PlainChrome,
        spaces = Spaces
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        chrome?: BoardChrome
        spaces?: readonly Space[]
    } = $props()

    const copy = getMapCopy()

    function targetOf(piece: MapPiece): BoardTarget {
        return piece.kind === 'pawn'
            ? pawnTarget(piece.playerId, piece.n)
            : monsterTarget(piece.monster)
    }

    const slotted = (shown: readonly MapPiece[]) =>
        shown
            .map((piece, slot) => ({ piece, slot }))
            .filter(({ piece }) => !copy?.glass?.inTray(pieceKey(piece)))

    let askAgain = $derived(
        chrome.crossSize && askAgainPresses(state, chrome.offer, chrome.crossSize)
    )
</script>

{#each spaces as { id } (id)}
    {@const geometry = spaceGeometry(id)}
    {@const { shown, more } = shownOn(state, copy?.glass?.offer ?? chrome.offer, id)}
    {#each slotted(shown) as { piece, slot } (pieceKey(piece))}
        {@const target = targetOf(piece)}
        {@const look = pickLookOf(chrome, target)}
        {@const dim = pieceDimmed(look, roleOf(chrome.offer, target))}
        <BoardPiece at={geometry.pieceSlots[slot]} piece={pieceKey(piece)} space={id}>
            <PickMotion
                {look}
                shadow={{ width: PieceFrame, height: PieceFrame, corner: PieceFrame / 2 }}
            >
                <PieceArt {piece} {paintOf} {dim} />
            </PickMotion>
        </BoardPiece>
        <PickChrome
            {target}
            {chrome}
            at={geometry.pieceSlots[slot]}
            width={PieceFrame}
            label={piece.kind === 'pawn' ? pawnPlace({ ...piece, spaceId: id }) : piece.monster}
            drawsChip={false}
            piece
            past={askAgain?.get(target)}
        />
    {/each}
    {#if more > 0 && copy?.glass?.spaceId !== id}
        <CountChip
            count="+{more}"
            x={geometry.countChip.x}
            y={geometry.countChip.y}
            dim={dimmedWithRest(chrome)}
        />
    {/if}
{/each}
