<script lang="ts">
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import type { BottomHandView } from '$lib/model/bottomHand.js'
    import { AnswerCardInset, SidewaysCardWidth } from '$lib/model/playedSlot.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    /** R-3.14.1, R-3.14.2 */
    let { hand }: { hand: BottomHandView } = $props()
    const gameSession = getGameSession()
    let lit = $derived(hand.cards.find(({ kind }) => kind === hand.answering?.lit))
</script>

{#if lit}
    <div
        class="answer-card"
        data-hand-of={gameSession.myPlayerId}
        data-hand-mode="answering"
        style:inset="{AnswerCardInset}px {AnswerCardInset}px auto auto"
        data-answer-card
    >
        <div class="row" data-hand-row>
            <div class="slot" data-hand-card={lit.kind} data-picked>
                <button
                    type="button"
                    class="face"
                    aria-label={lit.label}
                    style:width="{SidewaysCardWidth}px"
                    onclick={() => void gameSession.answerWithCard(lit.kind)}
                >
                    <ActionCardFace
                        faceShown
                        kind={lit.kind}
                        number={lit.number}
                        paint={hand.paint}
                        width={SidewaysCardWidth}
                    />
                    <span class="glow" aria-hidden="true" data-glow></span>
                </button>
            </div>
        </div>
    </div>
{/if}

<style>
    .answer-card {
        position: absolute;
        z-index: 30;
    }

    .face {
        position: relative;
        display: block;
        border-radius: 8px;
        line-height: 0;
    }

    .glow {
        position: absolute;
        inset: -3px;
        border: 3px solid var(--feudum-accent);
        border-radius: 10px;
        box-shadow: 0 0 0 4px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
        pointer-events: none;
    }
</style>
