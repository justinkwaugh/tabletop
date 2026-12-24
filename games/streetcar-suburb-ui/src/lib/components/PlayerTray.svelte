<script lang="ts">
    import type { HydratedStreetcarPlayerState } from '@tabletop/streetcar-suburb'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { COLOR_NAMES, lineColors, PIECE_COLORS, transitOf } from '$lib/board/palette.js'
    import PieceGlyph from './PieceGlyph.svelte'

    let { playerState }: { playerState: HydratedStreetcarPlayerState } = $props()

    const session = getGameSession()

    const playerId = $derived(playerState.playerId)
    const isActive = $derived(session.gameState.activePlayerIds.includes(playerId))
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerId)
    )
    const line = $derived(lineColors(playerState.color))
    const transit = $derived(transitOf(playerState.color))
    const score = $derived(session.score(playerId))
    const spoken = $derived(
        `${session.lineName(playerId)} line${isWinner ? ', winner' : isActive ? ', playing' : ''}, ${score.total} points`
    )
</script>

<!-- A player's card: their line's colour across the top with their name and total, then a tile
     for each colour, its houses taken times the cubes their lines reach making its points, and
     the cost of their separate lines at the foot. -->
<div
    class="card"
    class:raised={isActive || isWinner}
    style:--line={line.line}
    style:--line-dark={line.dark}
>
    <div class="band">
        {#if transit === 'bike'}
            <svg class="ride" viewBox="0 0 26 16" aria-hidden="true">
                <g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="6.5" cy="10.4" r="4.4" stroke-width="1.6"></circle>
                    <circle cx="19.5" cy="10.4" r="4.4" stroke-width="1.6"></circle>
                    <path
                        d="M6.5 10.4 L10 4 L17.6 4 L12.6 10.4 Z M12.6 10.4 L9.2 2.4 M7.6 2.2 H10.8 M19.5 10.4 L17 1.6 H19.8"
                        stroke-width="1.5"
                    ></path>
                </g>
            </svg>
        {:else}
            <svg class="ride" viewBox="0 0 26 16" aria-hidden="true">
                <path d="M9 4 L15 0.8" stroke="#fff" stroke-width="1.2" stroke-linecap="round"
                ></path>
                <rect x="1" y="4" width="24" height="10" rx="2.5" fill="#fff"></rect>
                <rect x="3.5" y="6" width="4" height="3.4" rx="0.6" fill={line.dark}></rect>
                <rect x="9.2" y="6" width="4" height="3.4" rx="0.6" fill={line.dark}></rect>
                <rect x="14.9" y="6" width="4" height="3.4" rx="0.6" fill={line.dark}></rect>
                <rect x="20.6" y="6" width="2.6" height="6" rx="0.6" fill={line.dark}></rect>
                <circle cx="6.5" cy="14.4" r="1.4" fill={line.dark}></circle>
                <circle cx="19.5" cy="14.4" r="1.4" fill={line.dark}></circle>
            </svg>
        {/if}
        <span class="name truncate">{session.getPlayerName(playerId)}</span>
        {#if isWinner}<span class="badge">Winner</span>{/if}
        <span class="total" aria-hidden="true">{score.total}</span>
        <span class="sr-only">{spoken}</span>
    </div>

    <div class="tiles" aria-hidden="true">
        {#each score.colors as entry (entry.color)}
            <div
                class="tile"
                class:scoring={entry.points > 0}
                style:--piece={PIECE_COLORS[entry.color].fill}
                style:--piece-edge={PIECE_COLORS[entry.color].edge}
                title="{COLOR_NAMES[entry.color]}: {entry.houses} house{entry.houses === 1
                    ? ''
                    : 's'} × {entry.cubes} cube{entry.cubes === 1 ? '' : 's'}"
            >
                <span class="op"></span>
                <PieceGlyph color={entry.color} size={15} />
                <span class="count" class:none={entry.houses === 0}>{entry.houses}</span>
                <span class="op">×</span>
                <svg class="cube" viewBox="0 0 14 14">
                    <path d="M7 1.2 L12.8 4.2 L7 7.2 L1.2 4.2 Z" class="top"></path>
                    <path d="M1.2 4.2 L7 7.2 L7 13 L1.2 10 Z" class="left"></path>
                    <path d="M12.8 4.2 L7 7.2 L7 13 L12.8 10 Z" class="right"></path>
                </svg>
                <span class="count" class:none={entry.cubes === 0}>{entry.cubes}</span>
                <span class="points">{entry.points}</span>
            </div>
        {/each}
    </div>

    <div class="foot" aria-hidden="true">
        <svg class="lane" viewBox="0 0 22 10">
            <path d="M2 8 L8 2 L14 8 L20 2" stroke={line.dark} stroke-width="4.4"></path>
            <path d="M2 8 L8 2 L14 8 L20 2" stroke={line.line} stroke-width="3"></path>
        </svg>
        <span class="lines"
            >{score.lines} separate line{score.lines === 1 ? '' : 's'} × −{session.gameState
                .penalty}</span
        >
        <span class="penalty" class:none={score.penalty === 0}
            >{score.penalty === 0 ? '0' : `−${score.penalty}`}</span
        >
    </div>
</div>

<style>
    .card {
        --rise: 1px;
        border-radius: 8px;
        background: var(--sc-panel);
        color: var(--sc-ink);
        box-shadow:
            inset 0 0 0 1px var(--sc-panel-edge),
            0 var(--rise) 0 rgb(0 0 0 / 0.3),
            0 calc(var(--rise) + 1px) 8px rgb(0 0 0 / 0.25);
        overflow: hidden;
        transition:
            transform 0.2s,
            box-shadow 0.2s;
    }

    .raised {
        --rise: 4px;
        transform: translateY(-2px);
        box-shadow:
            inset 0 0 0 2px var(--line),
            0 var(--rise) 0 rgb(0 0 0 / 0.3),
            0 calc(var(--rise) + 1px) 10px rgb(0 0 0 / 0.3);
    }

    .band {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 12px 7px 11px;
        background: linear-gradient(
            to bottom,
            color-mix(in srgb, var(--line) 88%, #fff),
            var(--line) 55%,
            color-mix(in srgb, var(--line) 82%, var(--line-dark))
        );
        color: #fff;
        box-shadow: inset 0 -1px 0 var(--line-dark);
        text-shadow: 0 1px 0 rgb(0 0 0 / 0.25);
    }

    .ride {
        width: 26px;
        height: 16px;
        flex-shrink: 0;
        filter: drop-shadow(0 1px 0 rgb(0 0 0 / 0.25));
    }

    .name {
        flex: 1;
        min-width: 0;
        font-size: 17px;
        font-weight: 700;
    }

    .badge {
        padding: 1px 7px;
        border-radius: 999px;
        background: #fff;
        color: var(--line-dark);
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        text-shadow: none;
    }

    .total {
        font-size: 24px;
        font-weight: 800;
        line-height: 1;
        font-variant-numeric: tabular-nums;
    }

    .tiles {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
        padding: 10px 10px 8px;
    }

    .tile {
        display: grid;
        grid-template-columns: 9px 15px auto;
        justify-content: center;
        justify-items: center;
        align-items: center;
        column-gap: 4px;
        row-gap: 2px;
        padding: 8px 4px 5px;
        border-radius: 7px;
        background: var(--sc-panel-inset);
        box-shadow:
            inset 0 4px 0 var(--piece),
            inset 0 5px 0 color-mix(in srgb, var(--piece-edge) 60%, transparent),
            inset 0 0 0 1px var(--sc-panel-rule);
        font-variant-numeric: tabular-nums;
    }

    .op {
        font-size: 11px;
        color: var(--sc-ink-faint);
        text-align: center;
    }

    .cube {
        width: 14px;
        height: 14px;
        stroke: var(--piece-edge);
        stroke-width: 0.9;
        stroke-linejoin: round;
    }

    .cube .top {
        fill: color-mix(in srgb, var(--piece) 70%, #fff);
    }

    .cube .left {
        fill: var(--piece);
    }

    .cube .right {
        fill: color-mix(in srgb, var(--piece) 72%, var(--piece-edge));
    }

    .count {
        min-width: 1.2ch;
        font-size: 15px;
        font-weight: 700;
        text-align: left;
    }

    .count.none {
        color: var(--sc-ink-faint);
        font-weight: 500;
    }

    .points {
        grid-column: 1 / -1;
        justify-self: stretch;
        margin-top: 3px;
        padding-top: 2px;
        border-top: 1px solid var(--sc-panel-rule);
        font-size: 19px;
        font-weight: 800;
        line-height: 1.15;
        text-align: center;
        color: var(--sc-ink-faint);
    }

    .scoring {
        background: #fff;
    }

    .scoring .points {
        color: var(--sc-ink);
    }

    .foot {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 0 10px 9px 12px;
        font-size: 13px;
        color: var(--sc-ink-quiet);
    }

    .lane {
        width: 22px;
        height: 10px;
        flex-shrink: 0;
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .lines {
        flex: 1;
    }

    .penalty {
        padding: 1px 8px;
        border-radius: 999px;
        background: rgb(176 52 40 / 0.12);
        color: #9b2a20;
        font-size: 14px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
    }

    .penalty.none {
        background: transparent;
        color: var(--sc-ink-faint);
    }
</style>
