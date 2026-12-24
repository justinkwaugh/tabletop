<script lang="ts">
    import { BASE_AP, LEVELS, type Level } from '@tabletop/mexica'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PieceIcon from './PieceIcon.svelte'
    import MaskIcon from './MaskIcon.svelte'

    const session = getGameSession()

    const me = $derived(session.myPlayer?.id)
    const game = $derived(session.gameState)
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)
    // Only on your turn: while you wait, the last move is shown over the card in its place.
    const shown = $derived(session.isActing)
    const tokens = $derived(me === undefined ? 0 : game.getPlayerState(me).actionTokens)
    const fill = $derived(me === undefined ? '#888' : session.playerFill(me))
    const left = (level: Level) => (me === undefined ? 0 : game.templesLeft(me, level))
    const usable = (level: Level) => session.templeLevels.includes(level)
</script>

<!-- Always drawn, hidden when it is not your turn, so the board stays put between turns. -->
<div class="tray" class:hidden={!shown} class:gone={ended} inert={!shown} aria-hidden={!shown}>
    <div class="ap">
        <span class="groove" title="Action points left this turn">
            {#each Array.from({ length: BASE_AP }, (_, i) => i) as pip (pip)}
                <span class="pip"><MaskIcon spent={pip >= session.apLeft} size={34} /></span>
            {/each}
            {#if tokens > 0}<span class="tokens" title="Action tokens">+{tokens}</span>{/if}
        </span>
        <button
            type="button"
            class="end"
            disabled={!session.canEndTurn}
            onclick={() => session.endTurn()}>End turn</button
        >
    </div>
    <div class="tools">
        {#each LEVELS as level (level)}
            <button
                type="button"
                class="tool"
                class:picked={session.tool === level}
                disabled={!usable(level)}
                title={`${level}-level temple (${level} AP)`}
                onclick={() => session.pickTool(level)}
            >
                <span class="stone"><PieceIcon piece={level} {fill} size={34} /></span>
                <span class="count">{left(level)}</span>
            </button>
        {/each}
        <button
            type="button"
            class="tool"
            class:picked={session.tool === 'canal'}
            disabled={!session.canDig}
            title="Canal (1 AP)"
            onclick={() => session.pickTool('canal')}
        >
            <span class="stone"><PieceIcon piece="canal" {fill} size={34} /></span>
            <span class="count">{game.singleCanalsLeft() + game.doubleCanalsLeft()}</span>
        </button>
        {#if game.bridgesLeft() > 0}
            <button
                type="button"
                class="tool"
                class:picked={session.tool === 'bridge'}
                disabled={!session.canBuildBridge}
                title="Bridge (1 AP)"
                onclick={() => session.pickTool('bridge')}
            >
                <span class="stone"><PieceIcon piece="bridge" {fill} size={34} /></span>
                <span class="count">{game.bridgesLeft()}</span>
            </button>
        {:else}
            <button
                type="button"
                class="tool"
                class:picked={session.tool === 'moveBridge'}
                disabled={!session.canMoveBridge}
                title="Move a bridge (1 AP)"
                onclick={() => session.pickTool('moveBridge')}
            >
                <span class="stone"><PieceIcon piece="bridge" {fill} size={34} /></span>
                <span class="count">↷</span>
            </button>
        {/if}
        <button
            type="button"
            class="tool"
            disabled={!session.canTakeToken}
            title="Take an action token (1 AP now, 1 AP later)"
            onclick={() => session.takeToken()}
        >
            <span class="stone"><PieceIcon piece="token" {fill} size={34} /></span>
            <span class="count">{game.tokenSupply()}</span>
        </button>
    </div>
</div>

<style>
    .tray {
        /* Seven tools fit across a 320 px phone. */
        --tile: clamp(34px, calc((100vw - 88px) / 7 - 4px), 58px);
        --icon: calc(var(--tile) * 0.72);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 2px 8px 10px;
        color: var(--mx-ink);
    }

    .tray.hidden {
        visibility: hidden;
    }

    /* At the game's end the ending takes the tray's room. */
    .tray.gone {
        display: none;
    }

    /* The action points and End turn share a row, the masks as big as leaves it room: the row
       is six masks and about 120 px of gaps, token count and button, in the card's width. */
    .ap {
        --mask: clamp(20px, calc((100vw - 184px) / 6), 30px);
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 36px;
    }

    /* The masks sit in a groove cut in the stone. */
    .groove {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 1px 8px;
        border-radius: 999px;
        background: rgb(60 45 25 / 0.12);
        box-shadow:
            inset 0 1px 3px rgb(40 25 5 / 0.4),
            0 1px 0 rgb(255 255 255 / 0.6);
    }

    .pip {
        display: grid;
        place-items: center;
    }

    .pip :global(svg) {
        width: var(--mask);
        height: var(--mask);
    }

    /* In the colour of the player to act, edged like the tools. */
    .end {
        padding: 3px 12px;
        border-radius: 999px;
        font-size: 16px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
        color: var(--ink);
        background: var(--fill);
        box-shadow:
            inset 0 -2px 0 color-mix(in srgb, var(--fill), black 25%),
            0 0 0 2px #a98e6e,
            0 2px 4px rgb(40 25 5 / 0.35);
    }

    .end:disabled {
        opacity: 0.38;
    }

    .end:not(:disabled):active {
        translate: 0 1px;
    }

    @media (max-width: 639px) {
        .end {
            padding: 3px 9px;
            font-size: 15px;
        }

        .groove {
            padding: 1px 5px;
        }
    }

    .tokens {
        margin-left: 2px;
        font-weight: 800;
        font-size: 16px;
    }

    .tools {
        display: flex;
        gap: 5px;
    }

    /* Stone tiles edged in the cards' tan, the count in a badge at the corner. */
    .tool {
        width: var(--tile);
        height: var(--tile);
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 9px;
        background: #a98e6e;
        box-shadow: 0 2px 4px rgb(40 25 5 / 0.35);
    }

    .tool.picked {
        background: var(--mx-target);
    }

    .stone {
        position: absolute;
        inset: 2px;
        display: grid;
        place-items: center;
        border-radius: 7px;
        background: var(--mx-stone-image) center / cover;
    }

    .tool.picked .stone {
        inset: 3px;
    }

    .tool :global(svg),
    .tool :global(.token) {
        width: var(--icon);
        height: var(--icon);
    }

    .tool :global(.token svg) {
        width: 100%;
        height: 100%;
    }

    .tool:disabled {
        opacity: 0.38;
    }

    .count {
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        position: absolute;
        right: -4px;
        bottom: -4px;
        min-width: 20px;
        height: 20px;
        padding: 0 4px;
        border-radius: 10px;
        font-size: 13px;
        line-height: 20px;
        color: #fff8ec;
        background: #0f5168;
        box-shadow: 0 0 0 1.5px #f2fbff;
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .tool:not(:disabled):hover .stone {
            background:
                linear-gradient(rgb(255 255 255 / 0.25), rgb(255 255 255 / 0.25)),
                var(--mx-stone-image) center / cover;
        }

        .end:not(:disabled):hover {
            background: color-mix(in srgb, var(--fill), white 14%);
        }
    }
</style>
