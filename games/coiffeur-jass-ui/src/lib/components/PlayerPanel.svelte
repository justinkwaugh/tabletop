<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { roleOf } from '$lib/utils/roles.js'
    import { netOf, signed, tallyText } from '$lib/utils/tally.js'
    import Tally from './Tally.svelte'

    // A player's tally: the net score, the points written, and the contracts still to play.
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
    const role = $derived(roleOf(state, playerId))
    const tally = $derived({ sticks: player.sticks, potatoes: player.potatoes })
</script>

<div class="panel" class:active>
    <div class="name" style:background={fill} style:color={ink}>
        <span class="player">{gameSession.getPlayerName(playerId)}</span>
        <span class="roles">
            {#if active}<span class="turn">Turn</span>{/if}
            {#if role}<span class="role {role.toLowerCase()}">{role}</span>{/if}
            {#if state.dealerId === playerId}Dealer{/if}
        </span>
    </div>
    <div class="body">
        <div class="tally">
            <div class="score" title={tallyText(tally)}>
                <span class="label">Score</span>
                {#if gameSession.scoreStyle === 'tally'}
                    <span class="marks"><Tally {tally} size={22} title={tallyText(tally)} /></span>
                {:else}
                    <span class="value">{signed(netOf(tally))}</span>
                {/if}
            </div>
            <div class="score">
                <span class="label">Points</span>
                <span class="points">{written}</span>
            </div>
        </div>
        <div class="counts">
            {#if gameSession.scoreStyle === 'numbers'}
                <span>{player.sticks} {player.sticks === 1 ? 'stick' : 'sticks'}</span>
                <span>{player.potatoes} {player.potatoes === 1 ? 'potato' : 'potatoes'}</span>
            {/if}
            <span>{left} {left === 1 ? 'contract' : 'contracts'} left</span>
            <span class="cards">{player.handCount} in hand · {won} won</span>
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

    .role {
        padding: 0 6px;
        border-radius: 4px;
        color: #fbf8ef;
        font-weight: 700;
    }

    .role.declarer {
        background: #9b2c2c;
    }

    .role.defender {
        background: #2f4f6f;
    }

    .marks {
        --stick: #2c6e49;
        --potato: #9b2c2c;
        display: inline-flex;
        min-height: 1.6rem;
        align-items: center;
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

    .counts {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        align-items: baseline;
        font-size: 0.85rem;
    }

    .cards {
        margin-left: auto;
        font-size: 0.8rem;
        opacity: 0.7;
        white-space: nowrap;
    }
</style>
