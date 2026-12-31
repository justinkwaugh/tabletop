<script lang="ts">
    import { MachineState } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'
    import { handBlocks } from '$lib/utils/handOrder.js'
    import { CardDeck, cardWidthShare, openCardTag } from '$lib/utils/cardStyle.js'

    let { playerId, showBacks = true }: { playerId: string; showBacks?: boolean } = $props()

    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const player = $derived(state.getPlayerState(playerId))
    const fill = $derived(gameSession.colors.getPlayerBgColorValue(playerId))
    const ink = $derived(gameSession.colors.getPlayerTextColorValue(playerId))
    const active = $derived(gameSession.shownActiveIds.includes(playerId))
    const declarer = $derived(state.contract?.declarerId === playerId)
    const partner = $derived(state.calledKingPlayedBy === playerId && !declarer)
    const passed = $derived(
        state.machineState === MachineState.Bidding && state.auction.passed.includes(playerId)
    )
    const won = $derived(gameSession.wonCardsOf(playerId))
    const openHand = $derived(showBacks ? gameSession.openHand(playerId) : undefined)
    // An open hand's suits and trumps, a row each.
    const openBlocks = $derived(handBlocks(openHand ?? []))
    // The Industrie und Glück pack prints no rank in its corners, so its open cards carry a tag.
    const tagged = $derived(gameSession.cardStyle.deck === CardDeck.IndustrieUndGlueck)
</script>

<div class="seat" class:active {@attach gameSession.cardPlaces.seat(playerId)}>
    <div class="plate" style:background={fill} style:color={ink}>
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        {#if state.dealerId === playerId}<span class="chip" title="Dealer">D</span>{/if}
        {#if state.forehandId() === playerId}<span class="chip" title="Forehand">F</span>{/if}
    </div>
    <div class="facts">
        {#if declarer}<span class="badge declarer">Declarer</span>{/if}
        {#if partner}<span class="badge partner">Partner</span>{/if}
        {#if passed}<span class="badge">Passed</span>{/if}
        {#if won > 0 || state.machineState === MachineState.Playing || state.machineState === MachineState.GivingTalonCard}
            <!-- The face-down cards won and how many; an outline until the first. -->
            <span class="won" title="{won} {won === 1 ? 'card' : 'cards'} won">
                <span
                    class="pile"
                    class:empty={won === 0}
                    class:deep={won > 4}
                    {@attach gameSession.cardPlaces.trickPile(playerId)}
                ></span>
                <span class="count">{won}</span>
                <span class="sr-only">{won === 1 ? 'card' : 'cards'} won</span>
            </span>
        {/if}
    </div>
    {#if openHand}
        <div
            class="open"
            class:tagged
            class:minimal={gameSession.cardStyle.deck === CardDeck.Minimal}
            style:--share={cardWidthShare(gameSession.cardStyle)}
            aria-label="{gameSession.getPlayerName(playerId)}'s open hand"
        >
            {#each openBlocks as cards (cards[0])}
                <div class="open-row" style:--n={cards.length}>
                    {#each cards as cardId (cardId)}
                        {@const tag = tagged ? openCardTag(cardId, gameSession.cardStyle) : undefined}
                        <div class="open-card" {@attach gameSession.cardPlaces.heldCard(cardId)}>
                            <Card {cardId} style={gameSession.cardStyle} />
                            {#if tag}
                                <span class="tag" class:red={tag.red} aria-hidden="true"
                                    >{tag.text}</span
                                >
                            {/if}
                        </div>
                    {/each}
                </div>
            {/each}
        </div>
    {:else if showBacks && player.handCount > 0}
        <div class="backs" style:--count={player.handCount}>
            {#each { length: player.handCount }, index (index)}
                <div class="back"><CardBack /></div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .seat {
        --card-w: 37px;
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
        padding: 3px 12px 2px;
        border-radius: 999px;
        font-weight: 700;
        /* Its edge is a border over the board, not a shadow (docs/phone-rendering.md). */
        border-bottom: 1px solid rgb(0 0 0 / 0.4);
        background-clip: padding-box;
    }

    .active .plate {
        outline: 3px solid #f2c94c;
        outline-offset: 2px;
    }

    .chip {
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
        min-height: 1.2em;
    }

    .won {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding-top: 3px;
    }

    /* The cards won, face down: one trick's worth, or a stack. */
    .pile {
        width: 18px;
        height: 27px;
        border: 2px solid #f1e7cf;
        border-radius: 3px;
        background: #2d3a7c;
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
        background: #2d3a7c;
    }

    .pile.deep::before {
        translate: 3px -3px;
    }

    .badge {
        padding: 0 6px;
        border-radius: 4px;
        background: rgb(0 0 0 / 0.3);
    }

    .badge.declarer {
        background: #9b2c2c;
    }

    .badge.partner {
        background: #2c6e49;
    }

    .backs {
        display: flex;
    }

    .back + .back {
        margin-left: -24px;
    }

    /* Ouvert: a row for each suit and one for the trumps, each card overlapping the last but for its
       corner index. Each row shows only the cards' index strip, fading out, with a gap to the next,
       so the suits stay apart (playtest). A side seat stacks its rows; the seat across the table
       sets --open-flow to row and --open-w to its width, so short rows share a line and the hand
       stays clear of the trick. */
    .open {
        --card-w: 66px;
        /* How much of each card shows, as a share of --card-w, and the widest a row may grow. */
        --shown: 0.29;
        --row-max: 300px;
        display: flex;
        flex-direction: var(--open-flow, column);
        flex-wrap: wrap;
        justify-content: center;
        align-items: flex-start;
        gap: 4px 12px;
        max-width: var(--open-w, none);
    }

    /* The cut cards fade out into the table. A mask is drawn offscreen on phones, but here only
       each row of index strips, and only while an ouvert game shows the hands
       (docs/phone-rendering.md); a gradient painted over the cards would need a solid colour to
       fade into, which the table's gradient has not. */
    .open-row {
        display: flex;
        height: calc(var(--card-w) * 0.54);
        overflow: hidden;
        mask-image: linear-gradient(to bottom, #000 58%, transparent);
    }

    .open-card {
        position: relative;
    }

    /* Each card shows --shown of --card-w, or less in a long row, which closes up to stay within
       --row-max, as the player's own hand does. */
    .open-card + .open-card {
        margin-left: calc(
            min(
                var(--card-w) * var(--shown),
                (var(--row-max) - var(--card-w) * var(--share)) / max(var(--n) - 1, 1)
            ) -
                var(--card-w) * var(--share)
        );
    }

    /* Industrie und Glück: each card shows a little more, under a tag with its name. */
    .open.tagged {
        --shown: 0.48;
    }

    /* The Minimal pack's indices are wider, for two figures at a size that reads, and taller, its
       suit under the rank. */
    .open.minimal {
        --shown: 0.38;
    }

    .open.minimal .open-row {
        height: calc(var(--card-w) * 0.62);
    }

    .tag {
        position: absolute;
        top: 3px;
        left: 3px;
        padding: 0 3px;
        border-radius: 4px;
        background: #f7f3ec;
        box-shadow: 0 0 0 1px #b9ae95;
        color: #2b2620;
        font-size: calc(var(--card-w) * var(--tag-size, 0.19));
        font-weight: 800;
        line-height: 1.15;
        white-space: nowrap;
    }

    .tag.red {
        color: #c0392b;
    }

    /* On a phone the table is scaled down, so the cards are drawn larger to keep the index legible. */
    :global(.portrait) .open {
        --card-w: 94px;
        --row-max: 228px;
    }

    :global(.portrait) .open.tagged {
        --shown: 0.35;
        --tag-size: 0.16;
    }
</style>
