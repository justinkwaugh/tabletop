<script lang="ts">
    import { CardBacks, TableSeat } from '@tabletop/card-games-ui'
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
    const chips = $derived([
        ...(state.dealerId === playerId ? [{ letter: 'D', title: 'Dealer' }] : []),
        ...(state.forehandId() === playerId ? [{ letter: 'F', title: 'Forehand' }] : [])
    ])
    const badges = $derived([
        ...(declarer ? [{ text: 'Declarer', color: '#9b2c2c' }] : []),
        ...(partner ? [{ text: 'Partner', color: '#2c6e49' }] : []),
        ...(passed ? [{ text: 'Passed' }] : [])
    ])
    const won = $derived(gameSession.wonPileOf(playerId))
    const showsWon = $derived(
        won.count > 0 ||
            state.machineState === MachineState.Playing ||
            state.machineState === MachineState.GivingTalonCard
    )
    const openHand = $derived(showBacks ? gameSession.openHand(playerId) : undefined)
    // An open hand's suits and trumps, a row each.
    const openBlocks = $derived(handBlocks(openHand ?? []))
    // The Industrie und Glück pack prints no rank in its corners, so its open cards carry a tag.
    const tagged = $derived(gameSession.cardStyle.deck === CardDeck.IndustrieUndGlueck)
</script>

<TableSeat
    {playerId}
    places={gameSession.cardPlaces}
    name={gameSession.getPlayerName(playerId)}
    {fill}
    {ink}
    {active}
    {chips}
    {badges}
    won={showsWon ? won : undefined}
>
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
                        {@const tag = tagged
                            ? openCardTag(cardId, gameSession.cardStyle)
                            : undefined}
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
    {:else if showBacks}
        <CardBacks count={player.handCount} dealKey={state.dealNumber()}>
            {#snippet back()}<CardBack />{/snippet}
        </CardBacks>
    {/if}
</TableSeat>

<style>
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
