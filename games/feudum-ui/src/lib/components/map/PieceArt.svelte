<script lang="ts">
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import type { MapPiece } from '$lib/model/mapView.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { MonsterSize, PawnSize, Rider } from '$lib/utils/boardGeometry.js'

    /** R-4.2.2, R-4.2.4 */
    let {
        piece,
        paintOf,
        dim = false
    }: {
        piece: MapPiece
        paintOf: (playerId: string) => SeatPaint
        dim?: boolean
    } = $props()
</script>

{#if piece.kind === 'pawn'}
    {#if piece.vessel}
        <g data-rides>
            <VesselToken
                vessel={piece.vessel}
                size={Rider.vesselSize}
                x={-Rider.vesselSize / 2}
                y={Rider.vesselTop}
                {dim}
            />
        </g>
    {/if}
    <PawnPiece
        paint={paintOf(piece.playerId)}
        character={piece.character}
        drunk={piece.drunk}
        size={PawnSize}
        x={-PawnSize / 2}
        y={-PawnSize / 2 - (piece.vessel ? Rider.rise : 0)}
        {dim}
    />
{:else}
    <MonsterToken
        monster={piece.monster}
        paint={piece.playerId ? paintOf(piece.playerId) : undefined}
        size={MonsterSize}
        x={-MonsterSize / 2}
        y={-MonsterSize / 2}
        {dim}
    />
{/if}
