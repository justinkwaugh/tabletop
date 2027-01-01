<script lang="ts">
    import type { Color } from '@tabletop/common'
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import {
        BarrelDisc,
        BarrelSulfur,
        BarrelSulfurSize,
        TrackDiscSize,
        seatBarrelCentre
    } from '$lib/utils/boardGeometry.js'

    /** R-4.10.2 */
    let {
        state,
        paintOf,
        colourOf,
        dim = false
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        colourOf: (playerId: string) => Color
        dim?: boolean
    } = $props()
</script>

{#each state.players as player (player.playerId)}
    {@const centre = seatBarrelCentre(colourOf(player.playerId), player.color)}
    {@const paint = paintOf(player.playerId)}
    <g data-barrel={player.playerId} data-sulfur={player.barrel}>
        <SeatToken
            kind="disc"
            {paint}
            size={TrackDiscSize}
            x={centre.x + BarrelDisc.x - TrackDiscSize / 2}
            y={centre.y + BarrelDisc.y - TrackDiscSize / 2}
            {dim}
        />
        {#each BarrelSulfur.slice(0, player.barrel) as offset, index (index)}
            <BoardPiece
                at={{ x: centre.x + offset.x, y: centre.y + offset.y }}
                piece="barrel:{player.playerId}:{index}"
            >
                <GoodToken
                    good="sulfur"
                    size={BarrelSulfurSize}
                    x={-BarrelSulfurSize / 2}
                    y={-BarrelSulfurSize / 2}
                    {dim}
                />
            </BoardPiece>
        {/each}
    </g>
{/each}
