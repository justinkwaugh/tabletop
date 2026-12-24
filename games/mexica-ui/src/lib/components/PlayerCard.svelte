<script lang="ts">
    import { LEVELS, type HydratedMexicaPlayerState, type Level } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PieceIcon from './PieceIcon.svelte'
    import MaskIcon from './MaskIcon.svelte'
    import PilliIcon from './PilliIcon.svelte'
    import { getTokenFlights } from '$lib/animators/tokenFlights.svelte.js'
    import { getScoreTicker } from '$lib/animators/scoreTicker.svelte.js'

    // A player's own patch of the island in the lake: their Pilli Mexica, the temples they have
    // left to build this period and their action tokens.
    let { playerState }: { playerState: HydratedMexicaPlayerState } = $props()

    const STACK_DRAWN = 3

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
    const ink = $derived(session.playerInk(playerId))
    const left = (level: Level) => session.gameState.templesLeft(playerId, level)
    const drawnOf = (level: Level) => Math.min(Math.max(left(level), 1), STACK_DRAWN)
    const range = (n: number) => Array.from({ length: n }, (_, i) => i)
</script>

<div class="card" class:active={isActive} style:--fill={fill} style:--ink={ink}>
    <div class="band">
        <span class="name truncate">{session.getPlayerName(playerId)}</span>
        {#if isWinner}<span class="status">Winner</span>{/if}
        <span class="score"><b {@attach ticker?.score(playerId)}>{playerState.score}</b> pts</span>
    </div>
    <div class="patch">
        <span class="pilli"><PilliIcon {fill} size={44} /></span>
        <span class="supply">
            {#each LEVELS as level (level)}
                <span
                    class="stack"
                    style:--drawn={drawnOf(level)}
                    title={`${left(level)} ${level}-level temples left this period`}
                >
                    {#each range(drawnOf(level)) as i (i)}
                        <span class="piece" class:none={left(level) === 0} style:--i={i}
                            ><PieceIcon piece={level} {fill} size={24} /></span
                        >
                    {/each}
                    {#if left(level) > 1}<span class="count">{left(level)}</span>{/if}
                </span>
            {/each}
        </span>
        <span class="tokens" title="Action tokens">
            <span class="mask" {@attach flights?.cardMask(playerId)}><MaskIcon size={22} /></span><b
                >{playerState.actionTokens}</b
            >
        </span>
    </div>
</div>

<style>
    .card {
        --piece: 25px;
        container-type: inline-size;
        position: relative;
        overflow: hidden;
        border-radius: 14px;
        color: #2a2218;
        background: var(--mx-lake-image) center / cover;
        box-shadow:
            inset 0 0 0 2px rgb(10 60 80 / 0.4),
            0 3px 8px rgb(10 30 20 / 0.35);
    }

    /* The player to act: a ring that shows on any seat's colour, white outside dark, drawn
       inside the card's edge as the side column clips anything outside it, and the lake round
       their patch turned to bright shallows. */
    .card.active {
        background:
            linear-gradient(rgb(150 240 230 / 0.5), rgb(150 240 230 / 0.5)),
            var(--mx-lake-image) center / cover;
    }

    .card.active::after {
        content: '';
        position: absolute;
        inset: 0;
        z-index: 1;
        border-radius: inherit;
        pointer-events: none;
        box-shadow:
            inset 0 0 0 3.5px #fffdf5,
            inset 0 0 0 5px #1f1a14;
    }

    .band {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 12px;
        background: var(--fill);
        color: var(--ink);
        font-size: 16px;
        font-weight: 700;
    }

    .name {
        min-width: 0;
    }

    .status {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .score {
        margin-left: auto;
        white-space: nowrap;
    }

    .score b {
        display: inline-block;
        transform-origin: 50% 60%;
        font-size: 18px;
        font-variant-numeric: tabular-nums;
    }

    .patch {
        display: flex;
        align-items: flex-end;
        gap: 10px;
        margin: 8px 10px;
        padding: 4px 10px 6px;
        border-radius: 10px;
        background: var(--mx-stone-image) center / cover;
        box-shadow:
            0 0 0 3px #a98e6e,
            0 0 0 5px rgb(255 255 255 / 0.25),
            0 4px 6px rgb(0 30 40 / 0.4);
    }

    .pilli {
        flex-shrink: 0;
        margin: -12px -2px 0 -4px;
    }

    .supply {
        display: flex;
        align-items: flex-end;
        gap: 10px;
        min-width: 0;
    }

    /* At most three of a level drawn, receding up and back, the count giving the rest. */
    .stack {
        position: relative;
        flex-shrink: 0;
        width: calc(var(--piece) * (1 + 0.28 * (var(--drawn) - 1)));
        height: calc(var(--piece) * (1 + 0.22 * (var(--drawn) - 1)));
    }

    .piece {
        position: absolute;
        left: calc(var(--piece) * 0.28 * var(--i));
        bottom: calc(var(--piece) * 0.22 * var(--i));
        z-index: calc(3 - var(--i));
        display: flex;
    }

    .stack :global(svg) {
        width: var(--piece);
        height: var(--piece);
    }

    .piece.none {
        opacity: 0.18;
    }

    .count {
        position: absolute;
        z-index: 4;
        right: -6px;
        bottom: -5px;
        min-width: 15px;
        height: 15px;
        padding: 0 3px;
        border-radius: 8px;
        font-size: 10px;
        font-weight: 800;
        line-height: 15px;
        text-align: center;
        color: #fff8ec;
        background: #2a2218;
    }

    /* The tokens can reach 12: room for a second digit after the first, so the mask stays put. */
    .tokens {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 1px;
        margin-left: auto;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }

    .tokens b {
        min-width: 2ch;
    }

    .mask {
        display: inline-flex;
    }

    /* A phone's narrower card: smaller pieces and a tighter patch. */
    @container (max-width: 300px) {
        .supply {
            --piece: 20px;
            gap: 8px;
        }

        .patch {
            gap: 7px;
            margin: 6px 8px;
            padding: 4px 8px 6px;
        }

        .pilli :global(svg) {
            width: 34px;
            height: 34px;
        }
    }
</style>
