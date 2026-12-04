<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import GuildColumn from '$lib/components/standings/GuildColumn.svelte'
    import { DeskColumnFoot, type DeskColumn } from '$lib/model/boardFocus.svelte.js'
    import { guildStandingsOf } from '$lib/model/guildStandings.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    /** Contract, Desk layout: for looking only; a press, drag or wheel here never pans the map. */
    let { box, column }: { box: BoundingBox; column: DeskColumn } = $props()

    const gameSession = getGameSession()
    const { paintOf } = gameSession

    let standings = $derived(
        guildStandingsOf(gameSession.gameState, (playerId) => gameSession.getPlayerName(playerId))
    )
    let seats = $derived(gameSession.gameState.players.length)

    function keep(event: Event) {
        event.stopPropagation()
    }
</script>

<div
    class="column"
    role="presentation"
    style:left="{box.x}px"
    style:top="{box.y}px"
    style:width="{box.width}px"
    style:height="{Math.max(0, box.height - DeskColumnFoot)}px"
    data-desk-column
    data-per-row={column.perRow}
    onpointerdown={keep}
    onmousedown={keep}
    ontouchstart={keep}
>
    <GuildColumn view={standings} {paintOf} {seats} perRow={column.perRow} />
</div>

<style>
    .column {
        position: absolute;
        z-index: 9;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        cursor: default;
    }
</style>
