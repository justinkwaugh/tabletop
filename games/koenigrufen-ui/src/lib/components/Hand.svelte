<script lang="ts">
    import { Hand } from '@tabletop/card-games-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardWidthShare } from '$lib/utils/cardStyle.js'
    import Card from './Card.svelte'

    let {
        cardWidth,
        width,
        restingShare
    }: { cardWidth: number; width: number; restingShare: number } = $props()

    const gameSession = getGameSession()

    // Laying away chooses cards; in play the first click picks a card and the second plays it.
    function choose(cardId: string) {
        if (gameSession.isLayingAway) {
            gameSession.toggleLayAway(cardId)
        } else {
            void gameSession.pickOrPlay(cardId)
        }
    }

    function isRaised(cardId: string): boolean {
        return gameSession.chosenToLayAway.includes(cardId) || gameSession.pickedCard === cardId
    }

    function isSelectable(cardId: string): boolean {
        return gameSession.isLayingAway
            ? gameSession.chosenToLayAway.includes(cardId) ||
                  gameSession.layAwayChoices.includes(cardId)
            : gameSession.playableCards.includes(cardId)
    }

    const choosing = $derived(gameSession.isLayingAway || gameSession.playableCards.length > 0)
</script>

{#snippet handCard(cardId: string)}
    {@const selectable = isSelectable(cardId)}
    {@const warned = gameSession.timingWarnings.some((entry) => entry.cardId === cardId)}
    <div class:warned>
        <Card
            {cardId}
            style={gameSession.cardStyle}
            {selectable}
            chosen={isRaised(cardId)}
            dimmed={choosing && !selectable}
            onclick={() => choose(cardId)}
        />
        {#if warned}<span class="warning" aria-hidden="true">!</span>{/if}
    </div>
{/snippet}

<Hand
    cardIds={gameSession.myHand}
    dealKey={gameSession.gameState.dealNumber()}
    card={handCard}
    {cardWidth}
    shownShare={cardWidthShare(gameSession.cardStyle)}
    {width}
    {restingShare}
    openCard={gameSession.pickedCard}
    liftOnHover={gameSession.liftsOnHover}
    bind:slides={gameSession.handMayShift}
    draggable={gameSession.playableCards}
    ondrop={(cardId) => gameSession.playCard(cardId)}
    handPlace={gameSession.cardPlaces.myHand()}
    cardPlace={(cardId) => gameSession.cardPlaces.heldCard(cardId)}
/>

<style>
    /* A card whose play decides a bonus: a red ring over the gold, and a red mark in its corner. */
    .warned :global(.card .face) {
        outline: 3px solid #e0533f;
    }

    .warning {
        position: absolute;
        top: -9px;
        left: 4px;
        display: grid;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #e0533f;
        color: #fff;
        font-size: 12px;
        font-weight: 800;
        pointer-events: none;
    }
</style>
