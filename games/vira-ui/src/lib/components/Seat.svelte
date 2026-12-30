<script lang="ts">
    import { MachineState } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { seatStanding } from '$lib/utils/standing.js'
    import { sortHand } from '$lib/utils/handOrder.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'

    let { playerId, showBacks = true }: { playerId: string; showBacks?: boolean } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const player = $derived(state.getPlayerState(playerId))
    const deal = $derived(state.dealNumber())
    const fill = $derived(gameSession.colors.getPlayerBgColorValue(playerId))
    const ink = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const active = $derived(state.activePlayerIds.includes(playerId))
    const won = $derived(gameSession.wonTricksOf(playerId))
    const standing = $derived(seatStanding(state, playerId))
    // An ouverte misär declarer's hand lies face up for everyone.
    const shownHand = $derived(
        state.shownHandId === playerId && player.hand
            ? sortHand(player.hand, undefined, gameSession.handHighToLow)
            : undefined
    )
</script>

<div class="seat" class:active {@attach gameSession.cardPlaces.seat(playerId)}>
    <div class="plate" style:background={fill} style:color={ink}>
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        {#if state.dealerId === playerId}<span class="chip" title="Dealer">D</span>{/if}
        {#if state.forehandId() === playerId}<span class="chip" title="Forehand">F</span>{/if}
    </div>
    <div class="facts">
        {#if standing}<span class="badge" class:declarer={standing.declarer}>{standing.text}</span
            >{/if}
        {#if won > 0 || state.machineState === MachineState.Playing}
            <!-- The face-down cards won and how many tricks; an outline until the first. -->
            <span class="won" title="{won} {won === 1 ? 'trick' : 'tricks'} won">
                <span
                    class="pile"
                    class:empty={won === 0}
                    class:deep={won > 1}
                    class:classic={gameSession.classicCards}
                    {@attach gameSession.cardPlaces.trickPile(playerId)}
                ></span>
                <span class="count">{won}</span>
                <span class="sr-only">{won === 1 ? 'trick' : 'tricks'} won</span>
            </span>
        {/if}
    </div>
    {#if showBacks && shownHand}
        <div
            class="shown"
            role="group"
            aria-label="{gameSession.getPlayerName(playerId)}’s open hand"
        >
            {#each shownHand as cardId (cardId)}
                <div class="open" {@attach gameSession.cardPlaces.heldCard(cardId)}>
                    <Card {cardId} />
                </div>
            {/each}
        </div>
    {:else if showBacks && player.handCount > 0}
        <!-- Drawn afresh each deal, as a hand's last card leaves its back hidden. -->
        {#key deal}
            <div class="backs" style:--gaps={Math.max(player.handCount - 1, 1)}>
                {#each { length: player.handCount }, index (index)}
                    <div class="back"><CardBack /></div>
                {/each}
            </div>
        {/key}
    {/if}
</div>

<style>
    .seat {
        --card-w: 40px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        color: #f1e7cf;
    }

    .plate {
        display: flex;
        align-items: center;
        gap: 6px;
        max-width: var(--plate-room, none);
        padding: 3px 12px 2px;
        border-radius: 999px;
        font-weight: 700;
        /* Its edge is a border over the board, not a shadow (docs/phone-rendering.md). */
        border-bottom: 1px solid rgb(0 0 0 / 0.4);
        background-clip: padding-box;
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .active .plate {
        outline: 3px solid #f2c94c;
        outline-offset: 2px;
    }

    .chip {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        font-size: 0.7rem;
        background: rgb(0 0 0 / 0.25);
    }

    .facts {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.8rem;
        /* As tall without the pile of tricks as with it, so nothing moves when play starts. */
        min-height: 30px;
    }

    .badge {
        padding: 0 6px;
        border-radius: 4px;
        background: rgb(0 0 0 / 0.3);
    }

    .badge.declarer {
        background: #9b2c2c;
    }

    .won {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding-top: 3px;
    }

    /* The cards won, face down: one trick's worth, or a stack. */
    .pile {
        --back: #9b2c2c;
        width: 18px;
        height: 27px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: var(--back);
    }

    /* The pale blue of the classic pack's back. */
    .pile.classic {
        --back: #8fb3ad;
    }

    .pile.empty {
        border-style: dashed;
        background: transparent;
        opacity: 0.6;
    }

    .count {
        font-size: 1.25rem;
        font-weight: 800;
        line-height: 1;
    }

    /* More than one trick: a second card behind, its edge showing up and to the right. Both are
       flat shapes rather than shadows (docs/phone-rendering.md). */
    .pile.deep {
        position: relative;
        border-color: transparent;
        background: transparent;
    }

    .pile.deep::before,
    .pile.deep::after {
        content: '';
        position: absolute;
        inset: -2px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: var(--back);
    }

    .pile.deep::before {
        translate: 3px -3px;
    }

    .backs {
        display: flex;
    }

    /* Each back shows 10px of the last, or less where a long hand has only `--backs-room`. */
    .back + .back {
        margin-left: calc(min(10px, var(--backs-room, 1000px) / var(--gaps)) - var(--card-w));
    }

    /* A hand laid face up, overlapped so each card's index shows. */
    .shown {
        --card-w: 46px;
        display: flex;
    }

    .open + .open {
        margin-left: calc(var(--open-step, 18px) - var(--card-w));
    }
</style>
