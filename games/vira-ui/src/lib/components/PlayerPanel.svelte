<script lang="ts">
    import { PinnarPerBet } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { balanceText, betarText, pinnarText } from '$lib/utils/contractText.js'
    import { seatStanding } from '$lib/utils/standing.js'

    // A player's chips won or lost, in pinnar and in betar and pinnar, and where they stand in
    // this hand.
    let { playerId }: { playerId: string } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const player = $derived(state.getPlayerState(playerId))
    const fill = $derived(gameSession.colors.getPlayerBgColorValue(playerId))
    const ink = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const active = $derived(state.activePlayerIds.includes(playerId))
    const won = $derived(gameSession.wonTricksOf(playerId))
    const standing = $derived(seatStanding(state, playerId))
    const chips = $derived.by(() => {
        const amount = Math.abs(player.balance)
        const betar = Math.floor(amount / PinnarPerBet)
        const pinnar = amount % PinnarPerBet
        const parts = [
            ...(betar > 0 ? [betarText(betar)] : []),
            ...(pinnar > 0 || betar === 0 ? [pinnarText(pinnar)] : [])
        ]
        return `${player.balance < 0 ? 'down ' : player.balance > 0 ? 'up ' : ''}${parts.join(', ')}`
    })
</script>

<div class="panel" class:active>
    <div class="name" style:background={fill} style:color={ink}>
        <span class="player">{gameSession.getPlayerName(playerId)}</span>
        <span class="roles">
            {#if active}<span class="turn">Turn</span>{/if}
            {#if state.dealerId === playerId}Dealer{/if}
            {#if state.forehandId() === playerId}Forehand{/if}
        </span>
    </div>
    <div class="body">
        <div class="score" title={chips}>
            <span class="label">Pinnar</span>
            <span class="value">{balanceText(player.balance)}</span>
            <span class="chips">{chips}</span>
        </div>
        <div class="hand">
            <span class="standing">{standing?.text ?? ''}</span>
            <span class="cards"
                >{player.handCount} in hand · {won} {won === 1 ? 'trick' : 'tricks'}</span
            >
        </div>
    </div>
</div>

<style>
    .panel {
        overflow: hidden;
        border-radius: 10px;
        border: 1px solid #8a7346;
        background: #f4ead2;
        color: #2f2414;
        box-shadow: 0 1px 0 rgb(0 0 0 / 0.4);
    }

    /* A thicker gold edge: the border turns gold and an unblurred ring outside it adds the width,
       taking no room, so nothing shifts. */
    .panel.active {
        border-color: #e8c35a;
        box-shadow:
            0 0 0 1px #e8c35a,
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
        font-size: 1.2rem;
    }

    .roles {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 400;
        font-size: 0.83rem;
        opacity: 0.9;
    }

    .turn {
        padding: 0 6px;
        border-radius: 4px;
        background: #e8c35a;
        color: #2f2414;
        font-weight: 700;
    }

    .body {
        display: flex;
        flex-direction: column;
        padding: 4px 10px 6px;
    }

    .body > * {
        padding: 3px 0;
        border-bottom: 1px solid #e2d4b0;
    }

    .body > :last-child {
        border-bottom: none;
    }

    .score {
        display: flex;
        align-items: baseline;
        gap: 8px;
    }

    .label {
        font-size: 0.77rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        opacity: 0.6;
    }

    .value {
        font-size: 1.76rem;
        font-weight: 700;
        line-height: 1.6rem;
    }

    .chips {
        margin-left: auto;
        font-size: 0.88rem;
        opacity: 0.7;
    }

    .hand {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
    }

    .standing {
        font-weight: 700;
        font-size: 1rem;
    }

    .cards {
        font-size: 0.88rem;
        opacity: 0.7;
        white-space: nowrap;
    }
</style>
