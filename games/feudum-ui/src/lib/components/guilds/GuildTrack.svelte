<script lang="ts">
    import { GuildTrackSpaces, type GuildId, type HydratedFeudumGameState } from '@tabletop/feudum'
    import BoardPiece from '$lib/components/map/BoardPiece.svelte'
    import RankMarker from '$lib/components/pieces/RankMarker.svelte'
    import ReeveDisc from '$lib/components/pieces/ReeveDisc.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { RankRadius, guildPrinted, guildSlot } from '$lib/utils/boardGeometry.js'
    import { rankMarkerAt, rankReeveAt, reeveSide, trackReadsDown } from '$lib/utils/rankMarkers.js'
    import { pieceTurn } from './pieceTurn.js'
    import { hexagonPoints } from '$lib/utils/trackShape.js'

    /** R-4.5.3 The apprentice space is used only at 4 and 5 players. */
    let {
        guild,
        state,
        paintOf
    }: {
        guild: GuildId
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
    } = $props()

    let spaces = $derived(GuildTrackSpaces.filter((space) => space.guild === guild))
    let track = $derived(state.guilds.tracks[guild])
    let printed = $derived(guildPrinted(guild))
    const turn = pieceTurn()

    const VeilRadius = 22
</script>

{#each spaces as space (space.id)}
    {@const at = guildSlot(space.id)}
    {@const holder = track[space.rank]}
    {@const unused = state.players.length < space.minPlayers}
    <g
        data-rank={space.rank}
        data-unused={unused ? '' : undefined}
        fill-opacity={unused && !printed ? 0.4 : undefined}
        stroke-opacity={unused && !printed ? 0.4 : undefined}
    >
        {#if printed}
            {#if unused}
                <polygon
                    data-veil
                    points={hexagonPoints(VeilRadius)}
                    transform="translate({at.x} {at.y})"
                    fill="var(--feudum-surface)"
                    fill-opacity="0.6"
                ></polygon>
            {/if}
        {:else}
            <polygon
                points={hexagonPoints(RankRadius)}
                transform="translate({at.x} {at.y})"
                fill="var(--feudum-parchment-shade)"
                stroke="var(--feudum-ink)"
                stroke-width="2"
            ></polygon>
            <text
                data-print-stand-in
                x={at.x}
                y={at.y + RankRadius + 13}
                text-anchor="middle"
                font-size="13"
                fill="var(--feudum-ink)"
                >{space.rank.charAt(0).toUpperCase()} · {space.dawnVp} vp</text
            >
        {/if}
    </g>
    {#if holder}
        <BoardPiece at={rankMarkerAt(space.id)} piece="rank:{space.id}">
            <RankMarker
                paint={paintOf(holder.playerId)}
                stars={state.statusStars(holder.playerId, guild)}
                reeve={holder.reeve ? reeveSide(guild, turn()) : 0}
                down={trackReadsDown(guild, turn())}
            />
        </BoardPiece>
        {#if holder.reeve}
            <BoardPiece at={rankReeveAt(space.id, turn())} piece="reeve:{space.id}">
                <ReeveDisc paint={paintOf(holder.playerId)} />
            </BoardPiece>
        {/if}
    {/if}
{/each}
