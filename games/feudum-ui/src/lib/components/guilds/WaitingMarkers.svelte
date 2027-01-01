<script lang="ts">
    import type { GuildId, HydratedFeudumGameState } from '@tabletop/feudum'
    import { GuildScale, guildPoint } from '$lib/utils/boardGeometry.js'
    import RankMarker from '$lib/components/pieces/RankMarker.svelte'
    import { placelessIn } from '$lib/model/guildStandings.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { answers } from '$lib/utils/answers.js'
    import { trackReadsDown } from '$lib/utils/rankMarkers.js'
    import { WaitingFade, WaitingScale, waitingMarkerAt } from '$lib/utils/waitingMarkers.js'

    let {
        guild,
        state,
        paintOf,
        nameOf,
        onpress
    }: {
        guild: GuildId
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        nameOf: (playerId: string) => string
        onpress?: (event: Event) => void
    } = $props()

    let seats = $derived(placelessIn(state, guild, nameOf))
</script>

{#each seats as { playerId, stars, label }, index (playerId)}
    {@const at = guildPoint(guild, waitingMarkerAt(guild, index))}
    <g
        transform="translate({at.x} {at.y}) scale({GuildScale * WaitingScale})"
        fill-opacity={WaitingFade}
        stroke-opacity={WaitingFade}
        pointer-events={onpress ? 'all' : undefined}
        cursor={onpress ? 'zoom-in' : undefined}
        data-waiting="{guild}:{playerId}"
        {@attach onpress && answers(onpress)}
    >
        <RankMarker
            paint={paintOf(playerId)}
            {stars}
            down={trackReadsDown(guild, 0)}
            said={label}
        />
    </g>
{/each}
