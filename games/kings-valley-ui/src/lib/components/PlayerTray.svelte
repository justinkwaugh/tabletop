<script lang="ts">
    import { Color } from '@tabletop/common'
    import { MOON_TOKENS, type HydratedKingsValleyPlayerState } from '@tabletop/kings-valley'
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
    const weaponKind = $derived(weaponOf(side))
    const weapon = $derived(LOOK_URLS[weaponPictureName(weaponKind)])
    const CRESCENT = 'M8 1 A7 7 0 1 0 14.72 9.95 A5.6 5.6 0 1 1 8 1 Z'
    const spoken = $derived(
        `${session.sideName(side)}${isWinner ? ', winner' : isActive ? ', playing' : ''}${hasMoons ? `, ${moons} moons` : ''}`
    )
</script>

<div
    class="banner"
    class:dragon={side === Color.Black}
    class:raised={isActive || isWinner}
    class:moonlit={hasMoons}
>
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
    <span class="lay">
        <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
        <span class="house">{session.sideName(side)}</span>
        {#if hasMoons}
            <span class="moons" aria-hidden="true">
                {#each { length: MOON_TOKENS }, place (place)}
                    <svg class="moon" class:spent={place >= moons} viewBox="0 0 16 16">
                        <path d={CRESCENT}></path>
                    </svg>
                {/each}
            </span>
        {/if}
    </span>
    <span class="sr-only">{spoken}</span>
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
        line-height: 1.15;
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

    .lay {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }

    .piece {
        flex-shrink: 0;
        width: 44px;
        height: 50px;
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

    /* The Moon Labyrinth's banner is taller, for a row of moons under the names, and its king
       and weapon larger to match; the row ends clear of the hammer's handle on a phone's
       narrower banner. A spent moon leaves its outline. */
    .moonlit {
        height: 74px;
    }

    .moonlit .piece {
        width: 50px;
        height: 62px;
    }

    .moons {
        display: flex;
        gap: 4px;
        margin-top: 3px;
    }

    .moon {
        width: 18px;
        height: 18px;
        overflow: visible;
    }

    .moon path {
        fill: currentColor;
        stroke: currentColor;
        stroke-width: 1;
        stroke-linejoin: round;
    }

    .moon.spent path {
        fill: none;
        stroke-dasharray: 1.8 1.3;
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

    .moonlit .weapon.hammer {
        height: 50px;
    }

    .moonlit .weapon.sword {
        height: 36px;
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
