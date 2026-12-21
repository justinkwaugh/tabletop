<script lang="ts">
    import {
        pieceColor,
        pieceSize,
        PYRAMID_COLORS,
        PyramidSize,
        type HydratedHomeworldsPlayerState
    } from '@tabletop/homeworlds'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { TOP_DOWN_VIEW } from '$lib/board/view.js'
    import { starsOf } from '$lib/board/layout.js'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { FIGURE_SHIP, figureBounds } from '$lib/board/figure.js'
    import PieceFigure from './PieceFigure.svelte'
    import TurnToken from './TurnToken.svelte'
    import EndToken from './EndToken.svelte'
    import { cardOutline, socketCentre, socketEdgeAt } from './cardOutline.js'
    import starsNear from '$lib/images/stars-near.webp'
    import starsFar from '$lib/images/stars-far.webp'

    let { playerState }: { playerState: HydratedHomeworldsPlayerState } = $props()

    const session = getGameSession()
    const playerId = $derived(playerState.playerId)
    const uid = $props.id()
    // The turn token, the size it is drawn in its socket on the card.
    const TOKEN_RADIUS = 40
    // The socket the token sits in, a little wider than the token.
    const SOCKET = TOKEN_RADIUS + 3
    // The card's size as laid out, which its face is drawn to.
    let width = $state(0)
    let height = $state(0)
    let nameHeight = $state(0)
    const socket = $derived(socketCentre(width, SOCKET))
    const playerColor = $derived(session.colors.getPlayerBgColorValue(playerId))
    // Screen pixels per table unit for the pieces on the card.
    const UNIT = 0.36
    const SHIP = FIGURE_SHIP
    // Each colour's row as tall as a Large ship, so the rows hold their places on every card.
    const ROW_HEIGHT = figureBounds([{ size: PyramidSize.Large, pose: SHIP }]).height * UNIT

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
    style:--player={playerColor}
    style:--token-radius="{TOKEN_RADIUS}px"
    style:--socket-x="{socket.x}px"
    style:--socket-y="{socket.y}px"
>
    <div class="tray" bind:clientWidth={width} bind:clientHeight={height}>
        <!-- The card's face, drawn as shapes rather than masked and filtered on a phone: the
                 table's stars lit in the player's colour round the socket, and its rim
                 in the player's colour; the token says whose turn it is. -->
        {#if width > 0}
            {@const outline = cardOutline(width, height, SOCKET)}
            <svg class="face" {width} {height} aria-hidden="true">
                <defs>
                    <pattern id="{uid}-near" patternUnits="userSpaceOnUse" width="331" height="331">
                        <image href={starsNear} width="331" height="331"></image>
                    </pattern>
                    <pattern id="{uid}-far" patternUnits="userSpaceOnUse" width="211" height="211">
                        <image href={starsFar} width="211" height="211"></image>
                    </pattern>
                    <radialGradient
                        id="{uid}-glow"
                        gradientUnits="userSpaceOnUse"
                        cx={socket.x}
                        cy={socket.y}
                        r="150"
                    >
                        <stop offset="0" stop-color={playerColor} stop-opacity="0.3"></stop>
                        <stop offset="1" stop-color={playerColor} stop-opacity="0"></stop>
                    </radialGradient>
                </defs>
                <path d={outline} fill="#100e1b"></path>
                <path d={outline} fill="url(#{uid}-glow)"></path>
                <path d={outline} fill="url(#{uid}-far)"></path>
                <path d={outline} fill="url(#{uid}-near)"></path>
                <path
                    d={cardOutline(width, height, SOCKET, 1)}
                    fill="none"
                    stroke={playerColor}
                    stroke-width="2"
                ></path>
            </svg>
        {/if}
        <div
            class="name flex items-center gap-2 font-semibold"
            bind:clientHeight={nameHeight}
            style:margin-right="{width - socketEdgeAt(width, SOCKET, nameHeight - 1) - 12}px"
        >
            <span class="truncate">{session.getPlayerName(playerId)}</span>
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
                    view={TOP_DOWN_VIEW}
                    facingFar={false}
                    uid="{uid}-token"
                />
            </svg>
        </span>
    {/if}
    <!-- When the game is over, the winner token is put in the turn token's place on the winner's
         card, or the draw token on both cards. -->
    {#each [{ presence: session.winnerToken, kind: 'win' as const, label: 'Winner token' }, { presence: session.drawToken, kind: 'draw' as const, label: 'Draw token' }] as ending (ending.kind)}
        {#if ending.presence.holds(playerId)}
            <span
                class="token"
                role="img"
                aria-label={ending.label}
                {@attach ending.presence.at(playerId)}
            >
                <svg
                    viewBox="{-TOKEN_RADIUS - 4} {-TOKEN_RADIUS - 4} {TOKEN_RADIUS * 2 +
                        8} {TOKEN_RADIUS * 2 + 8}"
                    width={TOKEN_RADIUS * 2 + 8}
                    height={TOKEN_RADIUS * 2 + 8}
                >
                    <EndToken
                        radius={TOKEN_RADIUS}
                        uid="{uid}-{ending.kind}"
                        kind={ending.kind}
                        homes={session.gameState.players.map((player) =>
                            session.homeStarsOf(player.playerId)
                        )}
                    />
                </svg>
            </span>
        {/if}
    {/each}
</div>

<style>
    /* A window onto the table's stars, lit in the player's colour round the token's socket, so
       the pyramids glow on it as they do on the board. The socket is a round bite from the top
       right corner (cardOutline.ts), its edge meeting the corner; the token overhangs the card
       into the room the players panel leaves round it. */
    .card {
        position: relative;
    }

    .tray {
        position: relative;
        isolation: isolate;
        padding: 0 12px 10px;
        color: var(--hw-table-ink);
    }

    .face {
        position: absolute;
        inset: 0;
        z-index: -1;
        overflow: visible;
        pointer-events: none;
    }

    /* The name in the player's colour, in the map's spaced capitals, over a glowing rule in it
       that runs to the socket. */
    .name {
        margin: 0 -12px;
        padding: 6px 8px 5px 12px;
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
