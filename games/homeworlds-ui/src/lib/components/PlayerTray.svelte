<script lang="ts">
    import {
        pieceColor,
        pieceSize,
        PYRAMID_COLORS,
        PyramidSize,
        type HydratedHomeworldsPlayerState
    } from '@tabletop/homeworlds'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { FLAT_VIEW } from '$lib/board/view.js'
    import { starsOf } from '$lib/board/layout.js'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { FIGURE_SHIP, figureBounds } from '$lib/board/figure.js'
    import PieceFigure from './PieceFigure.svelte'
    import TurnToken from './TurnToken.svelte'

    let { playerState }: { playerState: HydratedHomeworldsPlayerState } = $props()

    const session = getGameSession()
    const playerId = $derived(playerState.playerId)
    const uid = $props.id()
    // The turn token, the size it is drawn in its socket on the card.
    const TOKEN_RADIUS = 40
    // Screen pixels per table unit for the pieces on the card.
    const UNIT = 0.36
    const SHIP = FIGURE_SHIP
    // Each colour's row as tall as a Large ship, so the rows hold their places on every card.
    const ROW_HEIGHT = figureBounds([{ size: PyramidSize.Large, pose: SHIP }]).height * UNIT

    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.length === 1 &&
            session.gameState.winningPlayerIds.includes(playerId)
    )
    const starMap = $derived(session.gameState.starMap)
    const home = $derived(starMap.homeworldOf(playerId))
    const byKind = (a: number, b: number) =>
        pieceSize(b) - pieceSize(a) ||
        PYRAMID_COLORS.indexOf(pieceColor(a)) - PYRAMID_COLORS.indexOf(pieceColor(b))
    const homeShips = $derived(
        home
            ? starMap
                  .ownShips(home, playerId)
                  .map((ship) => ship.piece)
                  .toSorted(byKind)
            : []
    )
    const homeStars = $derived(
        home
            ? starsOf(home).map((star) => ({
                  piece: star.piece,
                  pose: { kind: 'star', yaw: star.yaw, lift: star.lift } satisfies PyramidPose
              }))
            : []
    )
    const fleet = $derived(
        starMap.systems
            .flatMap((system) => starMap.ownShips(system, playerId))
            .map((ship) => ship.piece)
            .toSorted(byKind)
    )
    // The fleet in a row for each colour, largest first, each colour in its own place on every
    // card: red and yellow over green and blue, as the Bank's order runs.
    const fleetRows = $derived(
        PYRAMID_COLORS.map((color) => ({
            color,
            ships: fleet.filter((ship) => pieceColor(ship) === color)
        }))
    )
</script>

<div
    class="card"
    style:--player={session.colors.getPlayerBgColorValue(playerId)}
    style:--token-radius="{TOKEN_RADIUS}px"
>
    <div class="shade">
        <div class="tray">
            <div class="name flex items-center gap-2 font-semibold">
                <span class="truncate">{session.getPlayerName(playerId)}</span>
                {#if isWinner}<span class="ms-auto whitespace-nowrap">Winner</span>{/if}
            </div>
            <div class="home">
                <span class="caption">home</span>
                <span class="pieces" class:ringed={home !== undefined}>
                    {#if home}
                        <PieceFigure pieces={homeStars} unit={UNIT} label="Home stars" />
                        {#each homeShips as ship (ship)}
                            <PieceFigure
                                pieces={[{ piece: ship, pose: SHIP }]}
                                unit={UNIT}
                                label="Ship"
                            />
                        {/each}
                    {:else}
                        <span class="none"
                            >{session.gameState.result ? 'destroyed' : 'not yet built'}</span
                        >
                    {/if}
                </span>
            </div>
            <div class="fleet">
                <span class="caption">fleet <b class="count">{fleet.length}</b></span>
                <div class="fleet-rows" style:--row-height="{ROW_HEIGHT}px">
                    {#each fleetRows as row (row.color)}
                        <span class="pieces">
                            {#each row.ships as ship (ship)}
                                <PieceFigure
                                    pieces={[{ piece: ship, pose: SHIP }]}
                                    unit={UNIT}
                                    label="Ship"
                                />
                            {/each}
                        </span>
                    {/each}
                </div>
            </div>
        </div>
    </div>
    <!-- The turn token sits in a socket cut from the card's corner, on the card of the player whose
         turn it is, for the look of the box's token: the prompt holds the turn's ending. -->
    {#if session.turnToken.holds(playerId)}
        <span
            class="token"
            role="img"
            aria-label="Turn token"
            {@attach session.turnToken.at(playerId)}
        >
            <svg
                viewBox="{-TOKEN_RADIUS - 4} {-TOKEN_RADIUS - 4} {TOKEN_RADIUS * 2 +
                    8} {TOKEN_RADIUS * 2 + 8}"
                width={TOKEN_RADIUS * 2 + 8}
                height={TOKEN_RADIUS * 2 + 8}
            >
                <TurnToken
                    radius={TOKEN_RADIUS}
                    view={FLAT_VIEW}
                    facingFar={false}
                    uid="{uid}-token"
                />
            </svg>
        </span>
    {/if}
</div>

<style>
    /* A window onto the table's stars, lit in the player's colour round the token's socket, so
       the pyramids glow on it as they do on the board. The socket is a round bite from the top
       right corner (--socket its radius), centred so its edge meets the card's corner and no
       sliver of the card is left there; the token overhangs the card into the room the players
       panel leaves round it. */
    .card {
        --socket: calc(var(--token-radius) + 3px);
        --corner: calc(var(--socket) * 0.7071);
        --socket-x: calc(100% - var(--corner));
        --socket-y: var(--corner);
        position: relative;
    }

    /* The card's shadow, on the card alone: the token is not under it as it scales in and out. */
    .shade {
        filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.5));
    }

    .tray {
        position: relative;
        border-radius: 12px;
        overflow: hidden;
        padding: 0 12px 10px;
        background:
            url('../images/stars-near.webp') 0 0 / 331px 331px,
            url('../images/stars-far.webp') 0 0 / 211px 211px,
            radial-gradient(
                circle at var(--socket-x) var(--socket-y),
                color-mix(in srgb, var(--player) 30%, transparent),
                transparent 150px
            ),
            #100e1b;
        box-shadow: inset 0 0 0 2px var(--player);
        color: var(--hw-table-ink);
        mask: radial-gradient(
            circle at var(--socket-x) var(--socket-y),
            transparent var(--socket),
            #000 calc(var(--socket) + 0.5px)
        );
    }

    /* The card's rim in the player's colour, round the socket too; the token says whose turn it
       is. */
    .tray::after {
        content: '';
        position: absolute;
        left: calc(var(--socket-x) - var(--socket) - 2px);
        top: calc(var(--socket-y) - var(--socket) - 2px);
        width: calc(2 * var(--socket) + 4px);
        height: calc(2 * var(--socket) + 4px);
        border-radius: 50%;
        border: 2px solid var(--player);
        pointer-events: none;
    }

    /* The name in the player's colour, in the map's spaced capitals, over a glowing rule in it
       that runs into the socket. */
    .name {
        margin: 0 -12px;
        padding: 6px calc(var(--corner) + var(--socket) + 4px) 5px 12px;
        border-bottom: 2px solid var(--player);
        box-shadow: 0 3px 10px -4px var(--player);
        color: color-mix(in srgb, var(--player) 55%, white);
        font-size: 17px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
    }

    .home,
    .fleet {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin-top: 6px;
    }

    /* The home system ringed as the map rings a homeworld. */
    .home .ringed {
        align-self: flex-start;
        padding: 3px 14px;
        border: 1.6px solid rgb(236 230 211 / 0.5);
        border-radius: 999px;
        background: rgb(120 140 255 / 0.05);
    }

    /* Two columns of one width, so each colour keeps its place from card to card; room in each
       for four Large ships, more than a colour's ships usually number. */
    .fleet-rows {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 160px));
        gap: 2px 14px;
    }

    .fleet-rows .pieces {
        min-height: var(--row-height);
    }

    .pieces {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 4px 4px;
        min-height: 30px;
    }

    .token {
        position: absolute;
        left: calc(var(--socket-x) - var(--token-radius) - 4px);
        top: calc(var(--socket-y) - var(--token-radius) - 4px);
        display: block;
    }

    .count {
        margin-left: 4px;
        font-size: 15px;
        letter-spacing: 0;
        color: var(--hw-table-ink);
    }

    /* Captions in the map's system labels' style. */
    .caption {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--hw-table-ink-quiet);
    }

    .none {
        font-size: 13px;
        letter-spacing: 0.04em;
        color: var(--hw-table-ink-quiet);
    }
</style>
