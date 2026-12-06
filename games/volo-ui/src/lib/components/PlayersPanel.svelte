<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BirdIcon from './BirdIcon.svelte'

    const session = getGameSession()
    const playing = $derived(session.gameState.activePlayerIds)
</script>

<div class="flex flex-col gap-3">
    {#each session.gameState.players as player (player.playerId)}
        {@const flocks = session.gameState.board.flocks(player.birds).length}
        <div class="card" class:playing={playing.includes(player.playerId)}>
            <div
                class="band truncate"
                style:background={session.colors.getPlayerBgColorValue(player.playerId)}
                style:color={session.colors.getPlayerTextColorValue(player.playerId)}
            >
                {session.getPlayerName(player.playerId)}
            </div>
            <div class="counts">
                <span class="count">{session.gameState.board.countOf(player.birds)}</span>
                <span class="caption">in the sky</span>
                <BirdIcon color={player.birds} size={18} />
                <span class="count">{flocks}</span>
                <span class="caption">{flocks === 1 ? 'flock' : 'flocks'}</span>
                <span></span>
                <span class="count">{session.gameState.supplyOf(player.playerId)}</span>
                <span class="caption">to add</span>
                <span></span>
            </div>
        </div>
    {/each}
</div>

<style>
    .card {
        border-radius: 10px;
        overflow: hidden;
        background: var(--volo-card);
        color: var(--volo-card-ink);
        box-shadow: 0 2px 6px rgb(30 45 60 / 0.2);
    }

    .card.playing {
        box-shadow:
            0 0 0 3px var(--volo-target),
            0 2px 6px rgb(30 45 60 / 0.2);
    }

    .band {
        padding: 4px 12px;
        font-size: 17px;
        font-weight: 600;
        letter-spacing: 0.03em;
    }

    .counts {
        display: grid;
        grid-template-columns: 2.2ch max-content 1fr;
        align-items: center;
        gap: 2px 8px;
        padding: 8px 12px;
    }

    .count {
        font-weight: 700;
        text-align: right;
        font-variant-numeric: tabular-nums;
    }

    .caption {
        color: var(--volo-card-quiet);
    }
</style>
