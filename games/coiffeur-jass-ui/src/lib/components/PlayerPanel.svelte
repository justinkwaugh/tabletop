<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { standingOf } from '$lib/utils/standing.js'
    import { marksText, netOf, signed, tallyText } from '$lib/utils/tally.js'

    // A player's tally (the net score and the points written), where they stand in this hand, and
    // what they have earned and have still to play.
    let { playerId }: { playerId: string } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const player = $derived(state.getPlayerState(playerId))
    const fill = $derived(gameSession.colors.getPlayerBgColorValue(playerId))
    const ink = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const active = $derived(state.activePlayerIds.includes(playerId))
    const won = $derived(gameSession.wonCardsOf(playerId))
    const written = $derived(player.slate.reduce((sum, cell) => sum + cell.written, 0))
    const left = $derived(state.remainingContracts(playerId).length)
    const standing = $derived(standingOf(state, playerId, gameSession.cardNames))
    const tally = $derived({ sticks: player.sticks, potatoes: player.potatoes })
</script>

<div class="panel" class:active>
    <div class="name" style:background={fill} style:color={ink}>
        <span class="player">{gameSession.getPlayerName(playerId)}</span>
        <span class="roles">
            {#if active}<span class="turn">Turn</span>{/if}
            {#if state.dealerId === playerId}Dealer{/if}
        </span>
    </div>
    <div class="body">
        <div class="tally">
            <div class="score" title={tallyText(tally)}>
                <span class="label">Score</span>
                <span class="value">{signed(netOf(tally))}</span>
            </div>
            <div class="score">
                <span class="label">Points</span>
                <span class="points">{written}</span>
            </div>
        </div>
        <div class="hand">
            <span class="standing">{standing ?? ''}</span>
            <span class="cards">{player.handCount} in hand · {won} won</span>
        </div>
        <div class="counts">
            <span>{marksText(tally)}</span>
            <span>{left} {left === 1 ? 'contract' : 'contracts'} left</span>
        </div>
    </div>
</div>

<style>
    .panel {
        overflow: hidden;
        border-radius: 10px;
        border: 1px solid #b9ae95;
        background: #fbf8ef;
        color: #2a2116;
        box-shadow: 0 1px 0 rgb(0 0 0 / 0.4);
    }

    /* A thicker gold edge: the border turns gold and an unblurred ring outside it adds the width,
       taking no room, so nothing shifts. */
    .panel.active {
        border-color: #f2c94c;
        box-shadow:
            0 0 0 1px #f2c94c,
            0 1px 0 rgb(0 0 0 / 0.4);
    }

    .name {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 4px 10px;
        font-weight: 700;
    }

    .player {
        font-size: 1.1rem;
    }

    .roles {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 400;
        font-size: 0.75rem;
        opacity: 0.9;
    }

    .turn {
        padding: 0 6px;
        border-radius: 4px;
        background: #f2c94c;
        color: #2a2116;
        font-weight: 700;
    }

    .body {
        display: flex;
        flex-direction: column;
        padding: 4px 10px 6px;
    }

    .body > * {
        padding: 3px 0;
        border-bottom: 1px solid #e4dccb;
    }

    .body > :last-child {
        border-bottom: none;
    }

    .tally {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .score {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .label {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        opacity: 0.6;
    }

    .value {
        font-size: 1.6rem;
        font-weight: 700;
        line-height: 1;
    }

    .points {
        font-size: 1.1rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .hand,
    .counts {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
    }

    .standing {
        font-weight: 700;
        font-size: 0.9rem;
    }

    .cards,
    .counts {
        font-size: 0.8rem;
        opacity: 0.7;
        white-space: nowrap;
    }
</style>
