<script lang="ts">
    import type { Player } from '@tabletop/common'
    import { PrairiePlayerState } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let gameSession = getGameSession()
    let { player, playerState }: { player: Player; playerState: PrairiePlayerState } = $props()

    let isTurn = $derived(gameSession.game.state?.activePlayerIds.includes(player.id))
</script>

<div class="relative">
    <div
        class="rounded-lg py-[3px] px-4 text-center font-medium flex flex-col justify-between"
        style:background={gameSession.colors.getPlayerUiColor(player.id)}
        style:color={gameSession.colors.getPlayerTextColorValue(playerState.playerId)}
        style:outline={isTurn ? '2px solid var(--pr-ink)' : undefined}
    >
        <h1 class="{isTurn ? 'text-xl font-semibold' : 'text-lg font-medium'} mb-2">
            {player.name}
        </h1>
    </div>
</div>
