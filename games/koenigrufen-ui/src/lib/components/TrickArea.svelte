<script lang="ts">
    import { wonByEmperorTrick } from '@tabletop/koenigrufen'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { ShownTrick } from '$lib/utils/trickMotion.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'

    // On a phone the caption sits on a pill over the foot of my card, clear of my seat below.
    let { captionInside = false }: { captionInside?: boolean } = $props()

    const gameSession = getGameSession()
    const animator = gameSession.trickAnimator

    // Play goes round clockwise on screen, so the next seat in turn order is on my left.
    const Places = ['bottom', 'left', 'top', 'right'] as const
    // The side places lean in; the trick animator turns a card into its lean as it lands.
    const Tilt = { bottom: 0, right: 8, top: 0, left: -8 } as const

    // The won trick still on the table lies under the cards led to the next.
    function placed({ plays, won }: ShownTrick) {
        const wonPlays = (won?.plays ?? []).map((play) => ({
            ...play,
            won: true,
            winning: play.playerId === won?.winnerId
        }))
        return [...wonPlays, ...plays.map((play) => ({ ...play, won: false, winning: false }))].map(
            (play, order) => {
                const place = Places[Math.max(gameSession.seatsFromMe.indexOf(play.playerId), 0)]
                return { ...play, order, place, tilt: Tilt[place] }
            }
        )
    }

    const plays = $derived(placed(gameSession.shownTrick))
    const won = $derived(gameSession.shownTrick.won)
    // The count of cards won, beside the winning card, says who took the trick.
    const gainPlace = $derived(plays.find((play) => play.winning)?.place)
    const showsGain = $derived(won !== undefined && !wonByEmperorTrick(won))
</script>

<div class="trick">
    {#each plays as play (play.cardId)}
        <div class="place {play.place}" style:z-index={play.order}>
            <div class="fly" data-tilt={play.tilt} {@attach animator.trickCard(play.cardId)}>
                <div class="tilt" style:rotate="{play.tilt}deg">
                    <div class="turn">
                        <Card cardId={play.cardId} style={gameSession.cardStyle} />
                        {#if play.won && !play.winning}
                            <div
                                class="shade"
                                {@attach animator.winnerMark(`shade:${play.cardId}`)}
                            ></div>
                        {/if}
                        {#if play.won}
                            <div class="reverse" aria-hidden="true"><CardBack /></div>
                        {/if}
                    </div>
                </div>
            </div>
        </div>
    {/each}
    <!-- Each trick has its own mark, so sweeping one never fades the next one's. -->
    {#key won?.plays.map((play) => play.cardId).join()}
        {#if won && showsGain}
            <div class="gain gain-{gainPlace}" {@attach animator.winnerMark(`caption:${won.plays[0].cardId}`)}>
                +{won.plays.length}<span class="sr-only"
                    >: {gameSession.getPlayerName(won.winnerId)} won the trick</span
                >
            </div>
        {:else if won}
            <div class="caption" class:inside={captionInside} {@attach animator.winnerMark(`caption:${won.plays[0].cardId}`)}>
                {gameSession.getPlayerName(won.winnerId)} won the {wonByEmperorTrick(won)
                    ? 'Emperor Trick'
                    : 'trick'}
            </div>
        {/if}
    {/key}
</div>

<style>
    .trick {
        --card-w: 104px;
        position: relative;
        width: 320px;
        height: 300px;
    }

    /* Placement only; the fly wrapper inside belongs to the trick animator. */
    .place {
        position: absolute;
        left: 50%;
        top: 50%;
    }

    .tilt {
        position: relative;
    }

    .bottom {
        transform: translate(-50%, -22%);
    }

    .top {
        transform: translate(-50%, -78%);
    }

    .left {
        transform: translate(-112%, -50%);
    }

    .right {
        transform: translate(12%, -50%);
    }

    .turn {
        position: relative;
    }

    /* The shade and the unseen back let the pointer through to the card, which shows its name. */
    .shade,
    .reverse {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .shade {
        border-radius: calc(var(--card-w) * 0.07);
        background: rgb(0 0 0 / 0.45);
    }

    .reverse {
        opacity: 0;
    }

    .gain {
        position: absolute;
        z-index: 20;
        font-size: 1.9rem;
        font-weight: 700;
        line-height: 1;
        color: #fff;
    }

    .gain-bottom,
    .gain-top {
        left: 50%;
        translate: -50% 0;
    }

    .gain-bottom {
        bottom: -38px;
    }

    .gain-top {
        top: -38px;
    }

    .gain-left,
    .gain-right {
        top: 50%;
        translate: 0 -50%;
    }

    .gain-left {
        right: calc(50% + var(--card-w) * 1.2);
    }

    .gain-right {
        left: calc(50% + var(--card-w) * 1.2);
    }

    .caption {
        position: absolute;
        left: 50%;
        bottom: -14px;
        transform: translateX(-50%);
        z-index: 20;
        white-space: nowrap;
        font-size: 0.85rem;
        color: #f1e7cf;
        text-shadow: 0 1px 0 rgb(0 0 0 / 0.7);
    }

    .caption.inside {
        bottom: 12px;
        padding: 1px 8px;
        border-radius: 999px;
        background: rgb(16 30 21 / 0.85);
    }
</style>
