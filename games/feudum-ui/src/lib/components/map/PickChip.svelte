<script lang="ts">
    import FeastBarrel from '$lib/components/guilds/FeastBarrel.svelte'
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import CrossedSwords from '$lib/components/pieces/CrossedSwords.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShieldMark from '$lib/components/pieces/ShieldMark.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import StarvedFood from '$lib/components/pieces/StarvedFood.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WeaponPicture from '$lib/components/pieces/WeaponPicture.svelte'
    import { isFightTab } from '$lib/model/boardChrome.js'
    import type { BoardChip, ChipArt } from '$lib/model/boardOffer.js'
    import type { PressReach } from '$lib/model/chipPress.js'
    import { ChipHeight, sizeOf } from '$lib/model/chipSize.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { answers } from '$lib/utils/answers.js'
    import { CardBox } from '$lib/utils/cardShape.js'
    import { LockBox, LockPaths, SackPath } from '$lib/utils/pieceShapes.js'
    import { BarrelPath } from '$lib/utils/trackShape.js'
    import {
        ChipGap,
        ChipPieceSize,
        ChipStepWidth,
        chipLayout,
        type PlacedArt
    } from '$lib/model/chipLayout.js'
    import FightPicture from './FightPicture.svelte'

    let {
        chip,
        y = 0,
        press,
        pressable = press !== undefined,
        reach,
        paint,
        paintOf,
        spent = false
    }: {
        chip: BoardChip
        y?: number
        press?: () => void
        pressable?: boolean
        reach?: PressReach
        /** A chip is drawn for the deciding seat alone: a marker on it is that seat's own. */
        paint?: SeatPaint
        /**
         * R-4.8.2 A tab's shield is the defending seat's; R-3.16.3 a feast's marker, its guest's.
         */
        paintOf?: (playerId: string) => SeatPaint
        spent?: boolean
    } = $props()

    const Height = ChipHeight
    const PieceSize = ChipPieceSize
    const StepWidth = ChipStepWidth
    let gap = $derived(sizeOf(chip).gap ?? ChipGap)
    const RimWidth = 2.2
    const CostTabCorner = 9
    const PlateMargin = 1
    const ShortRing = { radius: 14.25, stroke: 3.5 }
    const CardHeight = ChipHeight - 6
    const CardWidth = (CardHeight * CardBox.width) / CardBox.height
    const LineCell = ChipPieceSize / 3

    type Placed = ChipArt & PlacedArt

    let layout = $derived(chipLayout(chip))
    let drawn = $derived({
        pieces: (chip.art ?? []).map((art, index): Placed => ({ ...art, ...layout.pieces[index] }))
    })
    const PlainMarker: SeatPaint = {
        fill: 'var(--feudum-wood-piece)',
        ink: 'var(--feudum-text)',
        edge: 'var(--feudum-map-ink)',
        owner: 'No seat'
    }

    let width = $derived(layout.innerWidth)
    let scaled = $derived(layout.scale === 1 ? '' : ` scale(${layout.scale})`)
    let threat = $derived(isFightTab(chip) && !spent)
    let tab = $derived(chip.tone === 'tab' && !threat)
    let told = $derived(spent || (!tab && !threat && !pressable))
    let ink = $derived(
        told
            ? 'var(--feudum-told-ink)'
            : threat
              ? 'var(--feudum-parchment-light)'
              : tab
                ? 'var(--feudum-ink)'
                : 'var(--feudum-accent)'
    )
    let fill = $derived(
        spent
            ? 'var(--feudum-dim)'
            : threat
              ? 'var(--feudum-tally)'
              : tab
                ? 'var(--feudum-parchment)'
                : 'var(--feudum-primary)'
    )
    let rim = $derived(
        told ? 'var(--feudum-text-muted)' : tab ? 'var(--feudum-halo)' : 'var(--feudum-accent)'
    )
    let up = $derived(reach ? reach.up / layout.scale : Height / 2)
    let down = $derived(reach ? reach.down / layout.scale : Height / 2)
</script>

<g
    transform="translate(0 {y}){scaled}"
    data-chip={chip.tone}
    data-chip-large={chip.large ? '' : undefined}
    data-chip-spent={spent ? '' : undefined}
    role={chip.art ? 'img' : undefined}
    aria-label={chip.art ? chip.label : undefined}
>
    <rect
        x={-width / 2}
        y={-Height / 2}
        {width}
        height={Height}
        rx={chip.tone === 'cost-tab' ? CostTabCorner : Height / 2}
        {fill}
        stroke={rim}
        stroke-width={threat || (tab && !spent) ? 3 : RimWidth}
    ></rect>
    {#if chip.art}
        {#each drawn.pieces as piece, index (index)}
            {@const left = piece.x - width / 2}
            {#if piece.kind === 'step'}
                <path
                    data-chip-step
                    d="M {left} 0 H {left + StepWidth - 4} M {left + StepWidth - 10} -6 L {left +
                        StepWidth -
                        4} 0 L {left + StepWidth - 10} 6"
                    fill="none"
                    stroke={ink}
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                ></path>
            {:else if piece.kind === 'disc'}
                <LocationDisc kind={piece.location} size={PieceSize} x={left} y={-PieceSize / 2} />
            {:else if piece.kind === 'badge'}
                <g data-chip-badge={piece.count}>
                    <circle
                        cx={left + PieceSize / 2}
                        cy="0"
                        r={PieceSize / 2}
                        fill="var(--feudum-text-muted)"
                        stroke="var(--feudum-halo)"
                        stroke-width="2"
                    ></circle>
                    <text
                        x={left + PieceSize / 2}
                        y="7"
                        text-anchor="middle"
                        font-size="19"
                        font-weight="800"
                        fill="var(--feudum-surface)"
                        style:font-family="var(--feudum-font-number)">{piece.count}</text
                    >
                </g>
            {:else if piece.kind === 'word'}
                <text
                    x={left}
                    y="8"
                    font-size="23"
                    font-weight="700"
                    fill={ink}
                    data-chip-word
                    style:font-family="var(--feudum-font-text)">{piece.text}</text
                >
            {:else if piece.kind === 'bonus'}
                <text
                    x={left}
                    y="8"
                    font-size="23"
                    font-weight="700"
                    fill={ink}
                    data-chip-bonus={piece.count}
                    style:font-family="var(--feudum-font-text)">{piece.text}</text
                >
            {:else if piece.kind === 'target'}
                <g data-chip-target={piece.piece.kind}>
                    <FightPicture
                        art={piece.piece}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                        paintOf={(playerId) => paintOf?.(playerId) ?? PlainMarker}
                    />
                </g>
            {:else if piece.kind === 'swords'}
                <CrossedSwords size={PieceSize} x={left} y={-PieceSize / 2} />
            {:else if piece.kind === 'starved'}
                <StarvedFood size={PieceSize} x={left} y={-PieceSize / 2} />
            {:else if piece.kind === 'weapon'}
                <WeaponPicture weapon={piece.weapon} size={PieceSize} x={left} y={-PieceSize / 2} />
            {:else if piece.kind === 'card'}
                <g data-chip-card={piece.card}>
                    <ActionCardFace
                        faceShown
                        kind={piece.card}
                        paint={paint ?? PlainMarker}
                        width={CardWidth}
                        x={left + (PieceSize - CardWidth) / 2}
                        y={-CardHeight / 2}
                    />
                </g>
            {:else if piece.kind === 'barrel' && piece.holds}
                {#if piece.short}
                    <!-- R-4.3-H3 The barrel is empty: a tile must bring its sulfur. -->
                    <circle
                        cx={left + PieceSize / 2}
                        cy="0"
                        r={ShortRing.radius}
                        fill="none"
                        stroke="var(--feudum-decline)"
                        stroke-width={ShortRing.stroke}
                        data-chip-short="barrel"
                    ></circle>
                {/if}
                <FeastBarrel
                    paint={paint ?? PlainMarker}
                    size={PieceSize}
                    x={left}
                    y={-PieceSize / 2}
                />
            {:else if piece.kind === 'barrel' || piece.kind === 'sack'}
                <g
                    transform="translate({left} {-PieceSize / 2}) scale({PieceSize / 24})"
                    data-chip-picture={piece.kind}
                >
                    <path
                        d={piece.kind === 'barrel' ? BarrelPath : SackPath}
                        fill={piece.kind === 'barrel'
                            ? (paint ?? PlainMarker).fill
                            : 'var(--feudum-wood-piece)'}
                        stroke={piece.kind === 'barrel'
                            ? (paint ?? PlainMarker).edge
                            : 'var(--feudum-wood-dark)'}
                        stroke-width="1.2"
                    ></path>
                </g>
            {:else if piece.kind === 'total'}
                <text
                    x={left}
                    y="8"
                    font-size="23"
                    font-weight="700"
                    fill={ink}
                    data-chip-total={piece.count}
                    style:font-family="var(--feudum-font-text)">{piece.text}</text
                >
            {:else}
                {#if piece.kind === 'good'}
                    <!-- R-4.3-H3 -->
                    {@const onTab = chip.tone === 'cost-tab'}
                    {#if !(piece.short && onTab)}
                        <rect
                            x={left - PlateMargin}
                            y={-PieceSize / 2 - PlateMargin}
                            width={PieceSize + 2 * PlateMargin}
                            height={PieceSize + 2 * PlateMargin}
                            rx="6"
                            fill="var(--feudum-good-plate)"
                            data-chip-plate
                        ></rect>
                    {/if}
                    {#if piece.short}
                        <circle
                            cx={left + PieceSize / 2}
                            cy="0"
                            r={onTab ? PieceSize / 2 + PlateMargin : ShortRing.radius}
                            fill="none"
                            stroke={onTab ? 'var(--feudum-danger)' : 'var(--feudum-decline)'}
                            stroke-width={onTab ? 2 : ShortRing.stroke}
                            data-chip-short={piece.good}
                        ></circle>
                    {/if}
                    <GoodToken good={piece.good} size={PieceSize} x={left} y={-PieceSize / 2} />
                {:else if piece.kind === 'pawn'}
                    <PawnPiece
                        paint={paint ?? PlainMarker}
                        character={piece.character}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'vessel'}
                    <VesselToken
                        vessel={piece.vessel}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'shilling'}
                    <ShillingToken value={1} size={PieceSize} x={left} y={-PieceSize / 2} />
                {:else if piece.kind === 'seatDisc'}
                    <SeatToken
                        kind="disc"
                        paint={paint ?? PlainMarker}
                        label={paint ? undefined : 'Disc'}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'reeve'}
                    <SeatToken
                        kind="reeve"
                        paint={paint ?? PlainMarker}
                        label={paint ? undefined : 'Reeve'}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'shield'}
                    <ShieldMark
                        paint={paintOf?.(piece.playerId) ?? PlainMarker}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'marker'}
                    {@const owner = piece.playerId ? paintOf?.(piece.playerId) : paint}
                    <SeatToken
                        kind="marker"
                        paint={owner ?? PlainMarker}
                        label={owner ? undefined : 'Influence marker'}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'monster'}
                    <MonsterToken
                        monster={piece.monster}
                        size={PieceSize}
                        x={left}
                        y={-PieceSize / 2}
                    />
                {:else if piece.kind === 'lock'}
                    <g
                        transform="translate({left} {-PieceSize / 2}) scale({PieceSize / LockBox})"
                        data-chip-lock
                    >
                        <path
                            d={LockPaths.shackle}
                            fill="none"
                            stroke={ink}
                            stroke-width="1.6"
                            stroke-linecap="round"
                        ></path>
                        <path d={LockPaths.body} fill={ink}></path>
                    </g>
                {:else if piece.kind === 'line'}
                    <g data-chip-line={piece.across ? 'across' : 'down'}>
                        {#each [0, 1, 2] as cell (cell)}
                            {@const step = (PieceSize - LineCell) / 2}
                            <rect
                                x={left + (piece.across ? cell * step : step)}
                                y={-PieceSize / 2 + (piece.across ? step : cell * step)}
                                width={LineCell}
                                height={LineCell}
                                rx="2"
                                fill="var(--feudum-parchment)"
                                stroke={ink}
                                stroke-width="2"
                            ></rect>
                        {/each}
                    </g>
                {:else}
                    <SealFace faceShown={false} size={PieceSize} x={left} y={-PieceSize / 2} />
                {/if}
                {#if piece.text !== undefined}
                    <text
                        x={left + PieceSize + gap}
                        y="8"
                        font-size="23"
                        font-weight="800"
                        fill={ink}
                        style:font-family="var(--feudum-font-number)">{piece.text}</text
                    >
                {/if}
            {/if}
        {/each}
    {:else}
        <text
            y="8"
            text-anchor="middle"
            font-size="23"
            font-weight="700"
            fill={ink}
            style:font-family="var(--feudum-font-text)">{chip.label}</text
        >
    {/if}
    {#if press && !spent}
        <rect
            x={-width / 2}
            y={-up}
            {width}
            height={up + down}
            fill="transparent"
            aria-hidden="true"
            pointer-events="all"
            cursor="pointer"
            data-chip-press
            {@attach answers(press)}
        ></rect>
    {/if}
</g>
