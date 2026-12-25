<script lang="ts">
    import { LEVELS, type HydratedMexicaPlayerState } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Maize from './Maize.svelte'
    import MaskIcon from './MaskIcon.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import PilliIcon from './PilliIcon.svelte'
    import ReedFringe from './ReedFringe.svelte'
    import { getTokenFlights } from '$lib/animators/tokenFlights.svelte.js'
    import { getScoreTicker } from '$lib/animators/scoreTicker.svelte.js'

    // A player's chinampa, a garden plot moored in the lake: their name on a cloth in their colour
    // under their Pilli Mexica, their score, the temples they have left to build this period and
    // their action tokens.
    let { playerState }: { playerState: HydratedMexicaPlayerState } = $props()

    const session = getGameSession()
    const flights = getTokenFlights()
    const ticker = getScoreTicker()

    const playerId = $derived(playerState.playerId)
    const isActive = $derived(session.gameState.activePlayerIds.includes(playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerId)
    )
    const fill = $derived(session.playerFill(playerId))
    const temples = $derived(
        LEVELS.map((level) => ({ level, left: session.gameState.templesLeft(playerId, level) }))
    )
</script>

<div
    class="card"
    class:active={isActive}
    style:--fill={fill}
    style:--ink={session.playerInk(playerId)}
>
    <div class="plot">
        <div class="cloth">
            <span class="name">{session.getPlayerName(playerId)}</span>
            {#if isWinner}<span class="winner">Winner</span>{/if}
            <span class="tokens" class:none={playerState.actionTokens === 0} title="Action tokens">
                <span class="mask" {@attach flights?.cardMask(playerId)}
                    ><MaskIcon size={24} /></span
                >{playerState.actionTokens}
            </span>
        </div>
        <div class="soil">
            <span class="score" title="Points"
                ><b {@attach ticker?.score(playerId, 'card')}>{playerState.score}</b></span
            >
            {#each temples as { level, left } (level)}
                <span
                    class="temple"
                    class:none={left === 0}
                    title={`Level ${level} temples left this period: ${left}`}
                >
                    <!-- Bare stone once they are all built. -->
                    <PieceIcon piece={level} fill={left > 0 ? fill : undefined} size={40} />
                    {#if left > 1}<span class="count">{left}</span>{/if}
                </span>
            {/each}
            <span class="maize"><Maize /></span>
        </div>
    </div>
    <div class="fringe"><ReedFringe /></div>
    <span class="figure"><PilliIcon {fill} size={80} /></span>
</div>

<style>
    /* The figure stands into the soil to `--foot`, less in a shallow bed, clear of the score. */
    .card {
        --foot: calc(var(--bed) * 0.36 - 14px);
        container-type: inline-size;
        position: relative;
        color: var(--mx-on-soil);
    }

    .plot {
        position: relative;
        overflow: hidden;
        padding: 4px;
        border-radius: 7px;
        background: var(--mx-reed);
        box-shadow: 0 2px 12px 4px var(--mx-shallows);
    }

    /* The plot of the player to act lies in bright shallows. */
    .active .plot {
        box-shadow:
            0 0 0 2px var(--mx-shallows-bright),
            0 2px 14px 6px var(--mx-shallows-bright);
    }

    .fringe {
        position: relative;
        margin: -2px 4px 0;
    }

    .cloth {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 33px;
        padding: 0 9px 0 58px;
        border-radius: 4px 4px 0 0;
        font-family: var(--mx-display);
        font-size: 16.5px;
        color: var(--ink);
        background: var(--fill);
    }

    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .winner {
        padding: 0 7px;
        border-radius: 4px;
        font-size: 14px;
        color: var(--fill);
        background: var(--ink);
    }

    .tokens {
        display: flex;
        align-items: center;
        gap: 4px;
        font-variant-numeric: lining-nums tabular-nums;
    }

    .tokens.none .mask {
        opacity: 0.4;
    }

    /* The score, the temples and the maize share the bed's whole width, the temples as large as
       that and its depth allow. */
    .soil {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 5px;
        height: var(--bed);
        padding: 0 6px 8px;
        border-radius: 0 0 4px 4px;
        background: var(--mx-soil-image) 0 0 / 272px;
    }

    .score {
        display: grid;
        flex: none;
        align-self: stretch;
        place-items: center;
        width: 60px;
        padding-top: calc(var(--foot) + 5px);
        font-family: var(--mx-display);
        font-size: min(38px, calc(var(--bed) * 0.54));
        line-height: 1;
    }

    .score b {
        display: inline-block;
        font-weight: 400;
        transform-origin: 50% 60%;
    }

    .temple {
        position: relative;
        flex: 0 1 min(52px, calc(var(--bed) - 10px));
    }

    .temple :global(svg) {
        width: 100%;
        height: auto;
    }

    .temple.none :global(svg) {
        opacity: 0.5;
    }

    .count {
        position: absolute;
        right: -3px;
        bottom: -5px;
        min-width: 18px;
        padding: 0 4px;
        border-radius: 9px;
        font-family: var(--mx-display);
        font-size: 13px;
        line-height: 18px;
        text-align: center;
        color: var(--mx-ink);
        background: var(--mx-on-soil);
    }

    .maize {
        flex: none;
        margin-left: 6px;
    }

    .maize :global(svg) {
        width: auto;
        height: calc(var(--bed) - 14px);
    }

    @container (width < 280px) {
        .maize {
            display: none;
        }
    }

    .figure {
        position: absolute;
        top: -19px;
        left: -4px;
        pointer-events: none;
    }

    .figure :global(svg) {
        width: calc(var(--foot) + 56px);
        height: calc(var(--foot) + 56px);
    }
</style>
