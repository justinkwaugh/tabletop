<script lang="ts">
    import { Color } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { weaponOf, weaponPictureName } from '$lib/board/looks.js'
    import PieceIcon from './PieceIcon.svelte'

    // A phone's small player cards, above the game: each player's banner cut down to their king
    // and, in the Moon Labyrinth, their moons left, raised while it is their turn, when their king's
    // weapon slides across its end as on the full banner. The names are on the full banners, which
    // each card opens.
    let { onopen }: { onopen: () => void } = $props()

    const session = getGameSession()
</script>

<div class="strip">
    {#each session.gameState.players as playerState (playerState.playerId)}
        {@const side = session.sideOf(playerState.playerId)}
        {@const turn =
            session.gameState.result === undefined
                ? session.gameState.activePlayerIds.includes(playerState.playerId)
                : session.gameState.winningPlayerIds.includes(playerState.playerId)}
        {@const hasMoons = playerState.moons !== undefined}
        {@const moons = session.moonsOf(playerState.playerId)}
        {@const playing =
            session.gameState.result === undefined &&
            session.gameState.activePlayerIds.includes(playerState.playerId)}
        {@const weaponKind = weaponOf(side)}
        {@const weapon = LOOK_URLS[weaponPictureName(weaponKind)]}
        <button
            type="button"
            class="small-card"
            class:dragon={side === Color.Black}
            class:turn
            aria-label={[
                `${session.getPlayerName(playerState.playerId)}, ${session.sideName(side)}`,
                turn ? (session.gameState.result === undefined ? ', playing' : ', winner') : '',
                hasMoons ? `, ${moons} moons` : '',
                '. Show the players'
            ].join('')}
            onclick={onopen}
        >
            <span class="piece"><PieceIcon {side} /></span>
            {#if hasMoons}
                <span class="moons" aria-hidden="true">
                    <svg viewBox="0 0 16 16"
                        ><path d="M8 1 A7 7 0 1 0 14.72 9.95 A5.6 5.6 0 1 1 8 1 Z"></path></svg
                    >{moons}
                </span>
            {/if}
            {#if weapon}
                <img
                    class="weapon {weaponKind}"
                    class:shown={playing}
                    src={weapon}
                    alt=""
                    aria-hidden="true"
                />
            {/if}
        </button>
    {/each}
</div>

<style>
    .strip {
        display: flex;
        gap: 8px;
        padding: 6px 8px 4px;
    }

    .small-card {
        position: relative;
        --field: var(--kv-stag-field);
        --edge: var(--kv-stag-edge);
        --rise: 1px;
        display: flex;
        flex: 1;
        align-items: center;
        gap: 4px;
        min-width: 0;
        height: 34px;
        padding: 0 8px 0 2px;
        border-radius: 5px 5px 12px 12px;
        background: var(--field);
        color: var(--kv-banner-ink);
        line-height: 1;
        box-shadow:
            inset 0 0 0 2px var(--edge),
            0 var(--rise) 0 rgb(0 0 0 / 0.5),
            0 calc(var(--rise) + 1px) 6px rgb(0 0 0 / 0.35);
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .small-card.dragon {
        --field: var(--kv-dragon-field);
        --edge: var(--kv-dragon-edge);
        color: var(--kv-banner-ink-dark);
    }

    /* Raised as the full banner is while it is the player's turn, with the accent's glow. */
    .small-card.turn {
        --rise: 3px;
        transform: translateY(-2px);
        box-shadow:
            inset 0 0 0 2px var(--edge),
            0 0 0 2px var(--kv-accent),
            0 var(--rise) 0 rgb(0 0 0 / 0.5),
            0 calc(var(--rise) + 1px) 8px rgb(0 0 0 / 0.35);
    }

    .piece {
        flex-shrink: 0;
        width: 24px;
        height: 30px;
    }

    .moons {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 2px;
        font-size: 14px;
        font-weight: 700;
    }

    /* As on the full banner, at the scale of the small card. */
    .weapon {
        position: absolute;
        right: 6px;
        top: 50%;
        width: auto;
        pointer-events: none;
        opacity: 0;
        transform: translate(8px, -50%) rotate(8deg);
        transition:
            opacity 0.25s,
            transform 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2);
    }

    .weapon.hammer {
        height: 24px;
    }

    .weapon.sword {
        height: 18px;
    }

    .weapon.shown {
        opacity: 1;
        transform: translate(0, -50%);
    }

    .moons svg {
        width: 13px;
        height: 13px;
        fill: currentColor;
    }
</style>
