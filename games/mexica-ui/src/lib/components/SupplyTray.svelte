<script lang="ts">
    import { LEVELS } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Tool } from '$lib/model/stagedSelection.js'
    import PieceIcon, { type TurnPiece } from './PieceIcon.svelte'

    // What a turn can be spent on, each on a stone of the island's own paving with how many are
    // left. As the dock along the board's foot it keeps its room between turns, so the board stays put,
    // and its stones sink under the water.
    let { dock = false }: { dock?: boolean } = $props()

    const session = getGameSession()

    const me = $derived(session.myPlayer?.id)
    const game = $derived(session.gameState)
    const shown = $derived(session.isActing)
    const fill = $derived(me === undefined ? '#888' : session.playerFill(me))

    type Stone = {
        piece: TurnPiece
        title: string
        count: number | string
        usable: boolean
        tool?: Tool
        press: () => void
    }

    const stones: Stone[] = $derived([
        ...LEVELS.map((level) => ({
            piece: level,
            title: `Level ${level} temple (${level} AP)`,
            count: me === undefined ? 0 : game.templesLeft(me, level),
            usable: session.templeLevels.includes(level),
            tool: level,
            press: () => session.pickTool(level)
        })),
        {
            piece: 'canal' as const,
            title: 'Canal (1 AP)',
            count: game.singleCanalsLeft() + game.doubleCanalsLeft(),
            usable: session.canDig,
            tool: 'canal' as const,
            press: () => session.pickTool('canal')
        },
        game.bridgesLeft() > 0
            ? {
                  piece: 'bridge' as const,
                  title: 'Bridge (1 AP)',
                  count: game.bridgesLeft(),
                  usable: session.canBuildBridge,
                  tool: 'bridge' as const,
                  press: () => session.pickTool('bridge')
              }
            : {
                  piece: 'bridge' as const,
                  title: 'Move a bridge (1 AP)',
                  count: '↷',
                  usable: session.canMoveBridge,
                  tool: 'moveBridge' as const,
                  press: () => session.pickTool('moveBridge')
              },
        {
            piece: 'token' as const,
            title: 'Take an action token (1 AP now, 1 AP later)',
            count: game.tokenSupply(),
            usable: session.canTakeToken,
            press: () => session.takeToken()
        }
    ])
</script>

<div class="tray" class:dock class:resting={!shown} inert={!shown} aria-hidden={!shown}>
    {#each stones as { piece, title, count, usable, tool, press }, index (piece)}
        <button
            type="button"
            class="tool"
            class:picked={tool !== undefined && session.tool === tool}
            disabled={!usable}
            {title}
            style:--n={index}
            onclick={press}
        >
            <span class="stone"></span>
            <span class="piece" class:temple={typeof piece === 'number'}
                ><PieceIcon {piece} {fill} size={40} /></span
            >
            <span class="count">{count}</span>
        </button>
    {/each}
</div>

<style>
    /* In the turn band the stones take what the figure, the words and the buttons leave. */
    .tray {
        --tile: clamp(46px, calc((100cqw - var(--figure-width) - 525px) / 7), 82px);
        display: flex;
        flex-shrink: 0;
    }

    /* A quay across the foot of the board, its seven stones within a thumb's reach. */
    .tray.dock {
        --tile: min(calc((100cqw - 12px) / 7), 62px);
        justify-content: center;
        padding: 4px 0 6px;
        border-top: 2px solid var(--mx-brick-joint);
        background: var(--mx-brick);
        box-shadow:
            inset 0 -3px 0 var(--mx-brick-foot),
            0 0 14px 3px var(--mx-shallows);
    }

    .tray.dock.resting {
        border-color: transparent;
        background: none;
        box-shadow: none;
    }

    .tool {
        position: relative;
        width: var(--tile);
        height: var(--tile);
        color: var(--mx-ink);
    }

    .dock .tool {
        height: min(var(--tile), 52px);
    }

    /* One square of the paving to a tool, from an unbroken row of it. */
    .stone {
        position: absolute;
        inset: 0;
        background-image: var(--mx-paving-image);
        background-position: calc((-4.35 - var(--n)) * var(--tile)) calc(-5.35 * var(--tile));
        background-size: calc(21.7 * var(--tile)) auto;
    }

    .piece {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding-bottom: calc(var(--tile) * 0.14);
        font-size: calc(var(--tile) * 0.25);
    }

    .tool :global(.piece svg),
    .tool :global(.piece .token) {
        width: calc(var(--tile) * 0.86);
        height: calc(var(--tile) * 0.86);
    }

    /* Temples stand up past the far edge of their stones, as they do on the island. */
    .tray:not(.dock) .tool :global(.temple svg) {
        flex-shrink: 0;
        width: calc(var(--tile) * 1.24);
        height: calc(var(--tile) * 1.24);
    }

    .dock .tool :global(.piece svg),
    .dock .tool :global(.piece .token) {
        width: calc(var(--tile) * 0.74);
        height: calc(var(--tile) * 0.74);
    }

    .tool :global(.piece .token svg) {
        width: 100%;
        height: 100%;
    }

    .count {
        position: absolute;
        right: 1px;
        bottom: 1px;
        min-width: 1.5em;
        padding: 0 0.3em;
        border-radius: 0.75em;
        font-family: var(--mx-display);
        font-size: clamp(12.5px, calc(var(--tile) * 0.22), 17px);
        line-height: 1.5;
        text-align: center;
        color: var(--mx-on-soil);
        background: var(--mx-ink);
    }

    .tool:disabled .piece {
        opacity: 0.34;
    }

    .tool:disabled .count {
        opacity: 0.45;
    }

    .picked .stone {
        box-shadow: inset 0 0 0 3px var(--mx-target);
    }

    .picked .piece {
        translate: 0 -3px;
    }

    .resting .stone {
        opacity: 0.13;
    }

    .resting .tool .piece,
    .resting .tool .count {
        opacity: 0.4;
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .tool:not(:disabled):hover .stone::after {
            position: absolute;
            inset: 0;
            background: rgb(255 255 255 / 0.3);
            content: '';
        }
    }
</style>
