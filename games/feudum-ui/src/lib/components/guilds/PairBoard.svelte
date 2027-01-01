<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import type { KnightRowId } from '@tabletop/feudum'
    import BenchGhostPiece from '$lib/components/bench/BenchGhostPiece.svelte'
    import type { ChipRoom } from '$lib/model/chipRoom.js'
    import type { CountPlace } from '$lib/model/countPlace.js'
    import { pieceSize, type PairBoard } from '$lib/model/guildPair.js'
    import type { PressReach } from '$lib/model/pressRoom.js'
    import { ownerPaint, type SeatPaint } from '$lib/model/seatPaint.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GuildBox, uprightTurn } from '$lib/utils/boardGeometry.js'
    import CountChips from './CountChips.svelte'
    import GuildArea from './GuildArea.svelte'
    import UprightArea from './UprightArea.svelte'

    let {
        board,
        standing,
        room,
        phone,
        presses,
        counted,
        strip,
        paint,
        press
    }: {
        board: PairBoard
        standing: BoundingBox
        room: ChipRoom
        phone: boolean
        presses: ReadonlyMap<string, PressReach>
        counted?: CountPlace
        strip?: BoundingBox
        paint: SeatPaint | undefined
        press: (action: () => void) => () => void
    } = $props()

    const gameSession = getGameSession()
    const { paintOf, colourPaintOf } = gameSession

    let long = $derived(standing.height)
    let turn = $derived(uprightTurn(board.guild))
    let staged = $derived(paint?.fill ?? 'var(--feudum-accent)')

    const uprightOn = ({ width, height }: BoundingBox) =>
        `width:${(height * long) / GuildBox.width}px;height:${(width * long) / GuildBox.width}px`
    const percent = (value: number, whole: number) => `${(value / whole) * 100}%`
    const place = ({ x, y, width, height }: BoundingBox) =>
        `left:${percent(x, GuildBox.width)};top:${percent(y, GuildBox.height)};width:${percent(width, GuildBox.width)};height:${percent(height, GuildBox.height)}`

    function rowPaint(row: KnightRowId): SeatPaint | undefined {
        return gameSession.gameState.guilds.knight.rows[row]
            ? ownerPaint(gameSession.gameState, row, paintOf, colourPaintOf)
            : undefined
    }
</script>

{#snippet landings()}
    {#each board.landed as { key, piece, point } (key)}
        {@const size = pieceSize(piece)}
        <g
            transform="translate({point.x} {point.y}) rotate({-turn})"
            pointer-events="none"
            data-pair-landed={key}
            data-pair-landed-piece={piece.kind}
        >
            <circle r={size / 2 + 3} fill="none" stroke={staged} stroke-width="4"></circle>
            <BenchGhostPiece {piece} {size} x={-size / 2} y={-size / 2} {rowPaint} />
        </g>
    {/each}
{/snippet}

<UprightArea guild={board.guild} {long}>
    <GuildArea
        guild={board.guild}
        state={board.state}
        {paintOf}
        {colourPaintOf}
        width={long}
        over={landings}
    />
    {#each board.lines as line, index (index)}
        <span class="line" style={place(line)} aria-hidden="true" data-pair-line></span>
    {/each}
    {#if strip}
        <span class="strip" style={place(strip)} aria-hidden="true" data-pair-strip></span>
    {/if}
    {#each board.pieces as piece (piece.id)}
        {#if piece.press}
            {@const reach = presses.get(piece.id)}
            <button
                type="button"
                class="piece lit"
                class:spread={reach !== undefined}
                style={place(piece.box)}
                aria-label={piece.label}
                title={piece.label}
                data-pair-piece={piece.id}
                data-pair-role="lit"
                onclick={press(piece.press)}
            >
                {#if reach}
                    <span class="upright" style={uprightOn(piece.box)}>
                        <span
                            class="press"
                            style:inset="{-reach.top}px {-reach.right}px {-reach.bottom}px {-reach.left}px"
                            data-grown-press={piece.id}
                        ></span>
                    </span>
                {/if}
                {#if piece.count !== undefined}
                    <span class="count" aria-hidden="true" data-pile-count>{piece.count}</span>
                {/if}
            </button>
        {:else}
            <span
                class="piece staged"
                style={place(piece.box)}
                style:--staged={staged}
                role="img"
                aria-label="{piece.label}, staged"
                data-pair-piece={piece.id}
                data-pair-role="staged"
            ></span>
        {/if}
    {/each}
    {#if board.counts}
        <CountChips
            counts={board.counts}
            {turn}
            board={{ box: standing, unit: long / GuildBox.width }}
            {room}
            {phone}
            {...counted ? { stands: counted } : {}}
            {paint}
            {press}
        />
    {/if}
</UprightArea>

<style>
    .line,
    .strip,
    .piece {
        position: absolute;
        box-sizing: border-box;
        padding: 0;
    }

    .line {
        border-radius: 8px;
        background: color-mix(in srgb, var(--feudum-accent) 30%, transparent);
        box-shadow: 0 0 0 3px var(--feudum-accent);
        pointer-events: none;
    }

    .strip {
        border: 3px solid var(--feudum-accent);
        border-radius: 6px;
        box-shadow: 0 0 0 3px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
        pointer-events: none;
    }

    .piece {
        border-radius: 8px;
    }

    .lit {
        border: 3px solid var(--feudum-accent);
        box-shadow: var(--lit-glow);
        background: transparent;
        cursor: pointer;
        container-type: size;
    }

    .spread {
        pointer-events: none;
    }

    .upright {
        position: absolute;
        left: 50%;
        top: 50%;
        translate: -50% -50%;
        rotate: var(--piece-turn, 0deg);
    }

    .press {
        position: absolute;
        pointer-events: auto;
    }

    .staged {
        border: 4px solid var(--staged);
        background: color-mix(in srgb, var(--staged) 25%, transparent);
        pointer-events: none;
    }

    /* R-4.1 */
    .count {
        --badge: min(16px, 100cqmin + 6px);
        position: absolute;
        right: -3px;
        bottom: -3px;
        min-width: var(--badge);
        padding: 0 2px;
        box-sizing: border-box;
        border-radius: calc(var(--badge) / 2);
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: calc(var(--badge) * 0.75);
        font-weight: 700;
        line-height: var(--badge);
        text-align: center;
        rotate: var(--piece-turn, 0deg);
    }
</style>
