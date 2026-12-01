<script lang="ts">
    import type { HydratedPontePlayerState } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { playerState }: { playerState: HydratedPontePlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const standing = $derived(session.gameState.standing(playerState.playerId))
</script>

<div class="tray" class:active={isActive}>
    <div
        class="ponte-side {color} flex items-center gap-2 rounded-t-[10px] px-3 py-1 font-semibold"
    >
        <span class="truncate text-[17px]">{session.getPlayerName(playerState.playerId)}</span>
        <span class="ms-auto text-[13px] tracking-[0.12em] whitespace-nowrap uppercase">
            {#if isWinner}Winner{:else if isActive}Playing{/if}
        </span>
    </div>
    <div class="body">
        <span class="count">{standing.points}</span>
        <span class="caption">points</span>
        <span class="count">{standing.islands}</span>
        <span class="caption">islands</span>
        <span class="count">{standing.bridges}</span>
        <span class="caption">bridges</span>
    </div>
</div>

<style>
    .tray {
        border-radius: 12px;
        background: var(--ponte-panel);
        box-shadow:
            inset 0 0 0 1px var(--ponte-panel-edge),
            var(--ponte-panel-shadow);
        color: var(--ponte-ink);
        overflow: hidden;
    }

    .tray.active {
        box-shadow:
            inset 0 0 0 2px var(--ponte-target),
            var(--ponte-panel-shadow);
    }

    .body {
        display: flex;
        align-items: baseline;
        gap: 4px;
        padding: 6px 12px;
    }

    .count {
        min-width: 1.4ch;
        text-align: right;
        font-size: 18px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .caption {
        margin-right: 10px;
        font-size: 13px;
        letter-spacing: 0.04em;
        color: var(--ponte-ink-quiet);
    }
</style>
