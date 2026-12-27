<script lang="ts">
    import { Color } from '@tabletop/common'
    import { PieceKind, pieceIdsOf, type HydratedTakPlayerState } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lookOf } from '$lib/board/looks.js'
    import PieceIcon from './PieceIcon.svelte'
    import CapstoneSlot from './CapstoneSlot.svelte'
    import whiteBand from '$lib/images/bands/white.webp'
    import blackBand from '$lib/images/bands/black.webp'
    import type { CardTicker } from '$lib/animators/cardTicker.js'

    let { playerState, ticker }: { playerState: HydratedTakPlayerState; ticker: CardTicker } =
        $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const size = $derived(session.gameState.board.size)
    const color = $derived(session.color(playerState.playerId))
    const reserve = $derived(session.gameState.board.reserve(color))
    const flats = $derived(session.gameState.board.flatCount(color))
    const komi = $derived(color === Color.Black ? session.komi : 0)
    // The name stands on a strip of the player's own wood (scripts/render-bands.mjs).
    const band = $derived(color === Color.Black ? blackBand : whiteBand)

    const options = $derived({ flat: false, square: session.squarePieces, turns: 0 })
    const stoneLook = $derived(
        lookOf(size, pieceIdsOf(size, color, PieceKind.Stone)[0], 'flat', options)
    )
    // Each capstone of the set, those still in the reserve first.
    const capstones = $derived(
        pieceIdsOf(size, color, PieceKind.Capstone).map((id, index) => ({
            look: lookOf(size, id, 'capstone', options),
            gone: index >= reserve.capstones
        }))
    )
</script>

<div class="tray tak-frame">
    <div class="inner tak-parchment">
        <div class="band" style:background-image="url({band})">
            <span class="name lettered truncate">{session.getPlayerName(playerState.playerId)}</span
            >
            <!-- Whose turn it is shows in the brass rim, leaving the name the band's width. -->
            {#if isWinner}<span class="state lettered">Winner</span>{/if}
        </div>
        <div class="body" class:pair={capstones.length > 1}>
            <span class="count">
                <span class="roll">
                    <strong {@attach ticker.count(color, 'stones')}>{reserve.stones}</strong>
                    <strong class="next" aria-hidden="true" {@attach ticker.next(color, 'stones')}
                    ></strong>
                </span>
                <PieceIcon look={stoneLook} height={28} />
            </span>
            <span class="capstones">
                {#each capstones as capstone, index (index)}
                    <CapstoneSlot
                        look={capstone.look}
                        gone={capstone.gone}
                        height={36}
                        place={ticker.capstone(color, index)}
                    />
                {/each}
            </span>
            <span
                class="flats"
                title="Flat stones on top of stacks, which decide a game without a road"
            >
                <span class="count">
                    <span class="roll">
                        <strong {@attach ticker.count(color, 'flats')}>{flats}</strong>
                        <strong
                            class="next"
                            aria-hidden="true"
                            {@attach ticker.next(color, 'flats')}
                        ></strong>
                    </span>
                    <span class="caption">flats</span>
                </span>
                {#if komi > 0}<span class="komi">+{komi} komi</span>{/if}
            </span>
        </div>
    </div>
    <span class="brass" class:shown={isActive} aria-hidden="true"></span>
</div>

<style>
    .tray {
        position: relative;
        color: var(--tak-count-ink);
        font-family: var(--tak-serif);
        font-weight: 700;
    }

    .inner {
        overflow: hidden;
        container-type: inline-size;
    }

    /* The turn's brass rim round the frame, in relief as the board's fittings are: lit along the
       top and left, shaded along the bottom and right, a dark edge either side. */
    .brass {
        position: absolute;
        inset: -4px;
        border-radius: 12px;
        border: 3.5px solid;
        border-color: var(--tak-brass-lit) var(--tak-brass-dim) var(--tak-brass-dim)
            var(--tak-brass-lit);
        box-shadow:
            0 0 0 1px var(--tak-brass-shade),
            inset 0 0 0 1px var(--tak-brass-shade),
            0 1.5px 0 1px rgb(20 8 0 / 0.22),
            0 2px 0 1.5px rgb(20 8 0 / 0.1);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.2s;
    }

    .brass.shown {
        opacity: 1;
    }

    .band {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 3px 14px;
        background-size: cover;
        background-position: center;
        box-shadow: inset 0 -1px 0 rgb(40 20 8 / 0.3);
    }

    /* The box's lettering: cream, outlined in oxblood, a dark shade behind, in offset copies
       rather than a blur. */
    .lettered {
        color: var(--tak-lettering);
        -webkit-text-stroke: 3px var(--tak-oxblood);
        paint-order: stroke fill;
        text-shadow:
            0 2px 0 rgb(0 0 0 / 0.2),
            1px 1px 0 rgb(0 0 0 / 0.15),
            -1px 1px 0 rgb(0 0 0 / 0.15);
    }

    /* Cut short with an ellipsis, which clips at the box: the room either side keeps the outline
       round the first and last letters whole, and the room below the descenders and the shade
       under them, which reach past the line. Smaller on a phone's narrow card, leaving room for
       a longer name. */
    .name {
        padding-inline: 4px;
        margin-inline: -4px;
        padding-block-end: 0.25em;
        margin-block-end: -0.25em;
        font-size: clamp(18px, 7.5cqi, 24px);
        /* The outline's 3px at full size, thinner as the name shrinks. */
        -webkit-text-stroke-width: 0.125em;
        letter-spacing: 0.02em;
        line-height: 1.3;
    }

    .state {
        margin-inline-start: auto;
        font-size: 17px;
        letter-spacing: 0.06em;
        white-space: nowrap;
    }

    .body {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 64px;
        padding: 8px 14px;
    }

    .count {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }

    .count strong {
        min-width: 2ch;
        font-size: 25px;
        text-align: end;
        font-variant-numeric: tabular-nums;
    }

    /* As a count changes, the digits that change roll, clipped to the count's line. */
    /* A fixed width, room for any count, so what is beside it never shifts as digits roll. */
    .roll {
        display: inline-grid;
        justify-items: end;
        width: 2.3ch;
        overflow: hidden;
        font-size: 25px;
        font-weight: 700;
    }

    .roll > strong {
        grid-area: 1 / 1;
    }

    .next {
        visibility: hidden;
    }

    /* Set well apart from the stones, still to the left of the card's middle. */
    .capstones {
        display: inline-flex;
        gap: 4px;
        margin-inline-start: 18px;
    }

    /* A phone's card is too narrow for a pair of capstones (7×7) at that spacing: close it up so
       the flat count keeps its room. */
    @container (width < 256px) {
        .body.pair {
            gap: 10px;
        }

        .body.pair .capstones {
            margin-inline-start: 4px;
        }
    }

    .flats {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        margin-inline-start: auto;
    }

    .komi {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 15px;
        color: var(--tak-count-quiet);
        white-space: nowrap;
    }

    .caption {
        font-size: 16px;
        letter-spacing: 0.03em;
        color: var(--tak-count-quiet);
    }
</style>
