<script lang="ts">
    import { Color } from '@tabletop/common'
    import type { HydratedKingsValleyPlayerState } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { weaponOf, weaponPictureName } from '$lib/board/looks.js'
    import PieceIcon from './PieceIcon.svelte'

    let { playerState }: { playerState: HydratedKingsValleyPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(session.gameState.activePlayerIds.includes(playerState.playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const side = $derived(session.sideOf(playerState.playerId))
    const moons = $derived(session.moonsOf(playerState.playerId))
    const hasMoons = $derived(playerState.moons !== undefined)
    // The king's weapon, laid across the banner's end on the player's turn.
    const weaponKind = $derived(weaponOf(side))
    const weapon = $derived(LOOK_URLS[weaponPictureName(weaponKind)])
    const spoken = $derived(
        `${session.sideName(side)}${isWinner ? ', winner' : isActive ? ', playing' : ''}${hasMoons ? `, ${moons} moons` : ''}`
    )
</script>

<!-- A banner in the side's colours, lifted for the player to move and for the winner. -->
<div class="banner" class:dragon={side === Color.Black} class:raised={isActive || isWinner}>
    {#if weapon}
        <img
            class="weapon {weaponKind}"
            class:shown={isActive}
            src={weapon}
            alt=""
            aria-hidden="true"
        />
    {/if}
    <span class="piece"><PieceIcon {side} /></span>
    <span class="who">
        <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
        <span class="house">{session.sideName(side)}</span>
    </span>
    <span class="sr-only">{spoken}</span>
    {#if hasMoons}
        <span class="tally" aria-hidden="true">
            <span class="count">{moons}</span><span class="caption">moons</span>
        </span>
    {/if}
</div>

<style>
    .banner {
        position: relative;
        --rise: 1px;
        --field: var(--kv-stag-field);
        --edge: var(--kv-stag-edge);
        display: flex;
        align-items: center;
        gap: 10px;
        height: 60px;
        margin-bottom: 5px;
        padding: 0 12px 0 6px;
        border-radius: 6px 6px 18px 18px;
        background: var(--field);
        color: var(--kv-banner-ink);
        box-shadow:
            inset 0 0 0 2px var(--edge),
            0 var(--rise) 0 rgb(0 0 0 / 0.5),
            0 calc(var(--rise) + 1px) 8px rgb(0 0 0 / 0.35);
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .banner.dragon {
        --field: var(--kv-dragon-field);
        --edge: var(--kv-dragon-edge);
        color: var(--kv-banner-ink-dark);
    }

    .piece {
        flex-shrink: 0;
        width: 44px;
        height: 54px;
    }

    .who {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
        line-height: 1.15;
    }

    .name {
        font-size: 17px;
        font-weight: 700;
    }

    .house {
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.8;
    }

    .tally {
        display: grid;
        grid-template-columns: 2ch max-content;
        column-gap: 4px;
        align-items: baseline;
        line-height: 1.15;
    }

    .count {
        text-align: right;
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .caption {
        font-size: 12px;
        opacity: 0.8;
    }

    /* Laid across the banner's end, clear of its edges, sliding into place as the turn comes
       round. Both drawn to one measure, so each height is its picture's at the same scale: the
       sword as long beside the hammer as it is on the board. */
    .weapon {
        position: absolute;
        right: 10px;
        top: 50%;
        width: auto;
        pointer-events: none;
        opacity: 0;
        transform: translate(10px, -50%) rotate(8deg);
        transition:
            opacity 0.25s,
            transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2);
    }

    .weapon.hammer {
        height: 46px;
    }

    .weapon.sword {
        height: 33px;
    }

    .weapon.shown {
        opacity: 1;
        transform: translate(0, -50%);
    }

    .raised {
        --rise: 5px;
        transform: translateY(-3px);
    }
</style>
