<script lang="ts">
    import type { HydratedPontePlayerState } from '@tabletop/ponte-del-diavolo'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import IslandIcon from './IslandIcon.svelte'

    let { playerState }: { playerState: HydratedPontePlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const standing = $derived(session.gameState.standing(playerState.playerId))

    // A bridge drawn as a straight arch.
    const BRIDGE_LOOK = LOOK_URLS['bridge-p2p0-tilt0']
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
        <span class="points">{standing.points}</span>
        <span class="caption">points</span>
        <span class="tally ms-auto" title="islands">
            <IslandIcon {color} />
            <span class="count">{standing.islands}</span>
            <span class="sr-only">islands</span>
        </span>
        <span class="tally" title="bridges">
            <img class="arch" src={BRIDGE_LOOK} alt="" aria-hidden="true" />
            <span class="count">{standing.bridges}</span>
            <span class="sr-only">bridges</span>
        </span>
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
        align-items: center;
        gap: 4px;
        padding: 6px 12px;
    }

    .points {
        font-size: 24px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }

    .caption {
        font-size: 13px;
        letter-spacing: 0.04em;
        color: var(--ponte-ink-quiet);
    }

    /* A tally: the piece, then its count; the two tallies held well apart. */
    .tally {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .tally + .tally {
        margin-left: 22px;
    }

    .count {
        min-width: 1.4ch;
        font-size: 18px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .arch {
        width: 30px;
        flex: none;
    }
</style>
