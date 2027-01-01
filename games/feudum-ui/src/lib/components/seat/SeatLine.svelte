<script lang="ts">
    import type { MouseEventHandler } from 'svelte/elements'
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import ScoreDisc from '$lib/components/pieces/ScoreDisc.svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { cardWords, scoreWords, type SeatPanelView } from '$lib/model/seatPanel.js'
    import { CardVeil } from '$lib/utils/cardVeil.js'
    import SeatHand from './SeatHand.svelte'
    import SeatName from './SeatName.svelte'

    /** R-3.1 The public count alone, and the cards played face up. */
    let {
        view,
        paint,
        label,
        onPress
    }: {
        view: SeatPanelView
        paint: SeatPaint
        label: string
        onPress: MouseEventHandler<HTMLButtonElement>
    } = $props()

    const CardWidth = 15
    const BackWidth = 13
    const Disc = 32

    const handId = $props.id()
    let { ribbon, cards } = $derived(view)
</script>

<article style:--seat={paint.fill} style:--on-seat={paint.ink} data-seat-panel={view.playerId}>
    <button
        type="button"
        class="line"
        class:deciding={ribbon.deciding}
        aria-label={label}
        aria-describedby={cards.handCount === undefined ? undefined : handId}
        data-open-seat-of={view.playerId}
        data-deciding={ribbon.deciding ? '' : undefined}
        onclick={onPress}
    >
        <SeatName {ribbon} />
        <span class="numbers">
            <span class="cards" style:--card-veil={CardVeil} data-seat-section="cards">
                {#each cards.played as card, index (index)}
                    <span
                        class="card"
                        class:ended={card.ended}
                        role="img"
                        aria-label={cardWords(card)}
                        title={cardWords(card)}
                        data-card-mark={card.mark}
                        data-seat-card={card.kind}
                        data-card-played
                    >
                        <span class="face" class:grey={card.use === 'forfeited'}>
                            <ActionCardFace
                                faceShown={true}
                                kind={card.kind}
                                number={card.number}
                                {paint}
                                width={CardWidth}
                            />
                        </span>
                    </span>
                {/each}
                {#if cards.handCount !== undefined}
                    <span class="held">
                        <SeatHand
                            id={handId}
                            handCount={cards.handCount}
                            {paint}
                            back={BackWidth}
                            beside
                        />
                    </span>
                {/if}
            </span>
            <span class="score" title={scoreWords(ribbon)} data-seat-score={ribbon.score}>
                <ScoreDisc {paint} score={ribbon.score} laurelled={ribbon.leading} size={Disc} />
            </span>
        </span>
    </button>
</article>

<style>
    .line {
        display: flex;
        width: 100%;
        height: 44px;
        align-items: center;
        gap: 0.45em;
        padding: 0 0.6em;
        border-radius: 6px;
        background-color: var(--seat);
        color: var(--on-seat);
        cursor: pointer;
        font-family: var(--feudum-font-text);
        font-size: 13px;
        line-height: 1.2;
        text-align: left;
    }

    .line.deciding {
        box-shadow: inset 0 0 0 0.16em var(--feudum-accent);
    }

    .numbers {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 0.65em;
        margin-left: auto;
        line-height: 0;
    }

    .cards {
        display: flex;
        align-items: center;
        gap: 0.3em;
    }

    .held {
        margin-left: 0.5em;
    }

    .card {
        position: relative;
    }

    /* The face's own title says less than the card's, and would show in its place. */
    .face {
        pointer-events: none;
    }

    .grey {
        filter: grayscale(1) brightness(0.72) opacity(0.8);
    }

    .ended::after {
        position: absolute;
        inset: 0;
        border-radius: 1px;
        background: var(--card-veil);
        content: '';
    }
</style>
