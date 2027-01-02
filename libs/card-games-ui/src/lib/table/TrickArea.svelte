<script lang="ts" module>
    import type { CompletedTrick } from '@tabletop/card-games'

    // What the table says of a won trick: what it gains its winner, in whatever the contract counts
    // (one trick, or its points), or words of the title's own.
    export type TrickOutcome = { readonly gain: number } | { readonly caption: string }
    export type TrickOutcomeOf = (won: CompletedTrick) => TrickOutcome
</script>

<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { CardContribution } from '@tabletop/card-games'
    import { tableLayout, type TrickPlace } from './tableLayout.js'
    import type { ShownTrick } from './trickMotion.js'
    import type { TrickCards } from './trickAnimator.js'

    let {
        trick,
        seats,
        places,
        animator,
        card,
        back,
        playerName,
        outcome,
        captionInside = false
    }: {
        trick: ShownTrick
        // From the viewer's seat round the table in turn order.
        seats: readonly string[]
        places?: readonly TrickPlace[]
        animator: TrickCards
        card: Snippet<[cardId: string]>
        back: Snippet
        playerName: (playerId: string) => string
        outcome: TrickOutcomeOf
        // A caption goes on a pill over the foot of the lowest card, clear of a seat close below.
        captionInside?: boolean
    } = $props()

    const trickPlaces = $derived(places ?? tableLayout(seats.length).trick)
    const won = $derived(trick.won)
    const said = $derived(won && outcome(won))
    // The won trick still on the table lies under the cards led to the next.
    const plays = $derived([...(won?.plays ?? []), ...trick.plays])

    function placeOf({ playerId }: CardContribution): TrickPlace {
        return trickPlaces[Math.max(seats.indexOf(playerId), 0)] ?? { x: 0, y: 0, tilt: 0 }
    }

    // The gain stands on the winning card's outer side.
    function outerSide({ x, y }: TrickPlace): string {
        if (Math.abs(x) >= 0.6) {
            return x < 0 ? 'left' : 'right'
        }
        return y < 0 ? 'above' : 'below'
    }
</script>

<div class="trick">
    {#each plays as play, order (play.cardId)}
        {@const place = placeOf(play)}
        {@const ofWon = order < (won?.plays.length ?? 0)}
        {@const winning = ofWon && play.playerId === won?.winnerId}
        <div
            class="place"
            style:z-index={order}
            style:transform="translate({place.x * 100 - 50}%, {place.y * 100 - 50}%)"
        >
            <div class="fly" data-tilt={place.tilt} {@attach animator.trickCard(play.cardId)}>
                <div class="tilt" style:rotate="{place.tilt}deg">
                    <div class="turn">
                        {@render card(play.cardId)}
                        {#if ofWon && !winning}
                            <div class="shade" {@attach animator.shade(play.cardId)}></div>
                        {/if}
                        {#if ofWon}
                            <div class="reverse" aria-hidden="true">{@render back()}</div>
                        {/if}
                    </div>
                </div>
            </div>
            {#if won && said && winning && 'gain' in said}
                <div class="gain {outerSide(place)}" {@attach animator.caption(won)}>
                    {said.gain < 0 ? '−' : '+'}{Math.abs(said.gain)}<span class="sr-only"
                        >: {playerName(won.winnerId)} won the trick</span
                    >
                </div>
            {/if}
        </div>
    {/each}
    {#if won && said && 'caption' in said}
        {#key won.plays[0]?.cardId}
            <div class="caption" class:inside={captionInside} {@attach animator.caption(won)}>
                {said.caption}
            </div>
        {/key}
    {/if}
</div>

<style>
    .trick {
        --card-w: var(--trick-card, 104px);
        position: relative;
        width: var(--trick-width, 320px);
        height: var(--trick-height, 300px);
    }

    /* Placement only; the fly wrapper inside belongs to the trick animator. */
    .place {
        position: absolute;
        left: 50%;
        top: 50%;
    }

    .tilt,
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
        border-radius: calc(var(--card-w) * var(--card-corner, 0.07));
        background: rgb(0 0 0 / 0.45);
    }

    .reverse {
        opacity: 0;
    }

    .gain {
        position: absolute;
        font-size: 1.9rem;
        font-weight: 700;
        line-height: 1;
        color: #fff;
    }

    .above,
    .below {
        left: 50%;
        translate: -50% 0;
    }

    .above {
        bottom: calc(100% + 12px);
    }

    .below {
        top: calc(100% + 12px);
    }

    .left,
    .right {
        top: 50%;
        translate: 0 -50%;
    }

    .left {
        right: calc(100% + var(--card-w) * 0.08);
    }

    .right {
        left: calc(100% + var(--card-w) * 0.08);
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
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
