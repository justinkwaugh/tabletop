<script lang="ts">
    import { ActionType, type Placement } from '@tabletop/bridges-of-shangri-la'
    import boardArt from '$lib/images/board.webp'
    import peaceArt from '$lib/images/peace.webp'
    import { BridgeImages } from '$lib/art/bridges.js'
    import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
    import {
        BOARD_SIZE,
        PEACE_MARKER,
        peaceMarkerFoot,
        spanBetween,
        TOKEN_HEIGHT,
        TOKEN_RADIUS,
        tokenFoot,
        villageCenter
    } from '$lib/board/geometry.js'
    import { scholarsOutline } from '$lib/board/peaceDim.js'
    import { BRIDGE_IMAGE_SIZE, spanCenter } from '$lib/board/spans.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import CrossingArrow from './board/CrossingArrow.svelte'
    import MigrationPreview from './board/MigrationPreview.svelte'
    import Scholars from './board/Scholars.svelte'
    import SlotTargets from './board/SlotTargets.svelte'
    import StrengthTag from './board/StrengthTag.svelte'
    import Token from './board/Token.svelte'
    import VillageTargets from './board/VillageTargets.svelte'

    let { scale }: { scale: number } = $props()

    const PEACE_DIM_RADIUS = 128
    const PEACE_DIM_COLOR = '#141a3a'
    const PEACE_DIM_OPACITY = 0.36
    const MARK_RADIUS = 7.5
    // At the upper right of a token's face.
    const MARK_OFFSET = { x: 20, y: -20 }

    const session = getGameSession()
    const animator = new BoardAnimator(session)

    const shown = $derived(animator.shown)
    const slotsByVillage = $derived(session.slotsByVillage)
    const targetsShown = $derived(!session.updatingVisibleState)
    const slotVillages = $derived(
        slotsByVillage ? [...new Set(session.slotTargets.map(({ village }) => village))] : []
    )

    function markCenter({ village, masterType }: Placement) {
        const student = shown.board.villages[village].spaces[masterType]?.student
        const foot = tokenFoot(village, masterType, student ? 'student' : 'master')
        return { x: foot.x + MARK_OFFSET.x, y: foot.y - TOKEN_HEIGHT + MARK_OFFSET.y }
    }

    const marks = $derived(session.marks)
</script>

<svg
    class="board"
    width={BOARD_SIZE}
    height={BOARD_SIZE}
    viewBox="0 0 {BOARD_SIZE} {BOARD_SIZE}"
    {@attach animator.attach}
>
    <defs>
        <radialGradient id="bridges-peace-dim">
            <stop offset="0.72" stop-color={PEACE_DIM_COLOR} stop-opacity={PEACE_DIM_OPACITY}
            ></stop>
            <stop offset="1" stop-color={PEACE_DIM_COLOR} stop-opacity="0"></stop>
        </radialGradient>
    </defs>
    <image href={boardArt} width={BOARD_SIZE} height={BOARD_SIZE}></image>

    {#each animator.peaceful as village (village)}
        {@const center = villageCenter(village)}
        <circle
            data-peace-dim={village}
            cx={center.x}
            cy={center.y}
            r={PEACE_DIM_RADIUS}
            fill="url(#bridges-peace-dim)"
        ></circle>
    {/each}

    {#each animator.peaceful as village (village)}
        {@const foot = peaceMarkerFoot(village)}
        <g transform="translate({foot.x} {foot.y})">
            <g data-peace={village}>
                <image
                    href={peaceArt}
                    x={-PEACE_MARKER.width / 2}
                    y={-PEACE_MARKER.height}
                    width={PEACE_MARKER.width}
                    height={PEACE_MARKER.height}
                ></image>
            </g>
        </g>
    {/each}

    {#each animator.bridges as { key, span } (key)}
        {@const center = spanCenter(span)}
        <g transform="translate({center.x} {center.y})">
            <g data-bridge={key}>
                <image
                    href={BridgeImages[key]}
                    x={-BRIDGE_IMAGE_SIZE / 2}
                    y={-BRIDGE_IMAGE_SIZE / 2}
                    width={BRIDGE_IMAGE_SIZE}
                    height={BRIDGE_IMAGE_SIZE}
                ></image>
            </g>
        </g>
    {/each}

    {#if targetsShown && (session.activeAction === ActionType.BeginJourney || slotsByVillage)}
        <VillageTargets {slotVillages} />
    {/if}

    <g
        class="pieces"
        class:passive={slotsByVillage || session.activeAction === ActionType.BeginJourney}
    >
        {#each animator.scholars as piece (piece.key)}
            {@const foot = tokenFoot(piece.village, piece.discipline, 'master')}
            <g transform="translate({foot.x} {foot.y})">
                <g data-scholars={piece.key}>
                    <Scholars
                        discipline={piece.discipline}
                        tone={session.toneOf(piece.playerId)}
                        student={piece.student}
                        studentKey={piece.key}
                    />
                </g>
            </g>
        {/each}
    </g>

    {#each animator.peaceful as village (village)}
        <path
            class="peace-dim"
            data-peace-dim={village}
            d={scholarsOutline(animator.scholars, village)}
            fill={PEACE_DIM_COLOR}
            fill-opacity={PEACE_DIM_OPACITY}
        ></path>
    {/each}

    {#if targetsShown}
        {#each marks.slots as mark (`${mark.village}-${mark.masterType}`)}
            {@const center = markCenter(mark)}
            <circle class="mark" cx={center.x} cy={center.y} r={MARK_RADIUS}></circle>
        {/each}
        {#each marks.crossings as { from, to, playerId } (`${from}-${to}`)}
            <CrossingArrow
                span={spanBetween(from, to)}
                reversed={from > to}
                color={session.colors.getPlayerUiColor(playerId)}
            />
        {/each}
    {/if}

    {#each shown.board.villages as village, index (index)}
        {@const strength = village.strength()}
        {@const villageStanding = session.standingOf(index)}
        {#if !village.stone && (strength > 0 || villageStanding)}
            <StrengthTag village={index} {strength} standing={villageStanding} boardScale={scale} />
        {/if}
    {/each}

    {#if targetsShown}
        {#if !slotsByVillage}
            <SlotTargets targets={session.slotTargets} />
        {/if}
        <MigrationPreview />
    {/if}

    {#each animator.fliers as flier (flier.key)}
        <g data-flier={flier.key}>
            <Token
                discipline={flier.discipline}
                tone={session.toneOf(flier.playerId)}
                rank={flier.rank}
            />
        </g>
    {/each}
</svg>

<style>
    .board {
        display: block;
        border-radius: 14px;
        user-select: none;
    }

    .passive {
        pointer-events: none;
    }

    .peace-dim {
        pointer-events: none;
    }

    .mark {
        fill: #ffe94a;
        stroke: #1b1712;
        stroke-width: 2.5;
        pointer-events: none;
    }
</style>
