<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import MaskIcon from './MaskIcon.svelte'
    import PilliIcon from './PilliIcon.svelte'
    import ReedFringe from './ReedFringe.svelte'
    import { getTokenFlights } from '$lib/animators/tokenFlights.svelte.js'
    import { getScoreTicker } from '$lib/animators/scoreTicker.svelte.js'

    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()
    const flights = getTokenFlights()
    const ticker = getScoreTicker()
</script>

<div class="strip">
    {#each session.gameState.players as { playerId, score, actionTokens } (playerId)}
        {@const fill = session.playerFill(playerId)}
        <button
            type="button"
            class:active={session.gameState.activePlayerIds.includes(playerId)}
            aria-label={`${session.getPlayerName(playerId)}: ${score} points, ${actionTokens} action tokens. Show the players`}
            style:--fill={fill}
            style:--ink={session.playerInk(playerId)}
            onclick={onopen}
        >
            <span class="plot">
                <b class="score" {@attach ticker?.score(playerId, 'strip')}>{score}</b>
                <span class="tokens" class:none={actionTokens === 0}>
                    <span class="mask" {@attach flights?.cardMask(playerId)}
                        ><MaskIcon size={18} /></span
                    >{actionTokens}
                </span>
            </span>
            <span class="fringe"><ReedFringe /></span>
            <span class="figure"><PilliIcon {fill} size={38} /></span>
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: clamp(4px, 2vw, 8px);
        height: 49px;
        padding: 8px clamp(5px, 2.5vw, 10px) 0;
    }

    /* Everything in a plot shrinks with it: four players leave each some 75 px on the narrowest
       phones, for a score of three figures and the tokens beside it. */

    button {
        container-type: inline-size;
        position: relative;
        display: flex;
        flex: 1;
        align-items: flex-start;
        min-width: 0;
        font-family: var(--mx-display);
        color: var(--ink);
    }

    .plot {
        position: relative;
        z-index: 1;
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: space-between;
        min-width: 0;
        height: 27px;
        padding: 0 clamp(1px, 3cqi, 5px) 0 clamp(20px, 30cqi, 30px);
        border: 2.5px solid var(--mx-reed);
        border-radius: 5px;
        background: var(--fill);
    }

    .active .plot {
        box-shadow: 0 0 5px 3px var(--mx-shallows-bright);
    }

    .score {
        font-size: clamp(14.5px, 20cqi, 18px);
        font-weight: 400;
        line-height: 1;
        transform-origin: 50% 60%;
    }

    .tokens {
        display: flex;
        align-items: center;
        gap: clamp(0px, 2cqi, 2px);
        font-size: clamp(11.5px, 14cqi, 13px);
    }

    .tokens :global(svg) {
        width: clamp(12px, 16cqi, 18px);
        height: clamp(12px, 16cqi, 18px);
    }

    .tokens.none {
        opacity: 0;
    }

    .fringe {
        position: absolute;
        inset: 24px 3px auto;
        height: 9px;
        overflow: hidden;
    }

    .figure {
        position: absolute;
        z-index: 1;
        top: -7px;
        left: clamp(-6px, 9cqi - 13px, -3px);
    }

    .figure :global(svg) {
        width: clamp(33px, 43cqi, 38px);
        height: clamp(33px, 43cqi, 38px);
    }
</style>
