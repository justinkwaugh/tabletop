<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { isRoyalty, majorOf, rankOf, suitOf } from '@tabletop/card-territory'
    import { cardRules, drawnAsMajor } from '../board/cardRules.js'
    import { coinRadius, coinSlots } from '../board/coins.js'
    import type { CoinPlace } from '../board/cardRules.js'
    import { squareness } from '../board/geometry.js'
    import {
        type Emblem,
        type EmblemPart,
        MAJOR_EMBLEMS,
        MAJOR_SCALE,
        SUIT_SCALE,
        emblemPlace,
        MINIMAL_TINTS,
        MINIMAL_STYLE,
        type MinimalStyle,
        RING,
        RING_CROWN
    } from '../board/emblems.js'
    import {
        type IconPart,
        LINE,
        LINE_SCALE,
        ROD_SPRIG_PARTS,
        SUIT_ICONS,
        type SuitIcon,
        suitIcon
    } from '../board/icons.js'
    import PowerCoin, { type CoinTable } from './PowerCoin.svelte'
    import { coinLook } from '../board/coinLook.svelte.js'
    import { numberLook } from '../board/numberLook.svelte.js'
    import { grownMiddle, settledIndexSize } from '../board/indexFigures.js'
    import { centreMark, numeralSpot } from '../board/centreNumeral.js'

    // A card's minimal face, after the print-and-play deck's: a bold emblem in the middle, the
    // suits' in a ring that royalty marks; the card's number over it; its name in the band along
    // its foot, which pyramids keep clear of on the board. The powers' coins stand where the tarot
    // faces have them. Centred on 0,0 inside an SVG.
    let {
        cardId,
        width,
        height,
        corner,
        coins,
        look = MINIMAL_STYLE,
        table,
        drawCoins = true,
        place = 'board'
    }: {
        cardId: number
        width: number
        height: number
        corner: number
        coins?: readonly Point[]
        look?: MinimalStyle
        table?: CoinTable
        // Whether its coins are drawn with it, or by the board over the marks on the table.
        drawCoins?: boolean
        place?: CoinPlace
    } = $props()

    const colors = {
        card: '#f6f2e7',
        ink: '#1c1a17',
        line: '#4a4238'
    }

    const slots = $derived(coinSlots(cardId, place))
    const radius = $derived(Math.min(width, height) * 0.11)
    // 0 upright, 1 on a square tile, between on a card changing shape as it flies.
    const square = $derived(squareness(width, height))

    const RANK_MARKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'P', 'Kn', 'Q', 'K']
    const extra = $derived(cardRules.extraCard(cardId))
    const mark = $derived(
        (drawnAsMajor(cardId) ? centreMark(cardId) : RANK_MARKS[(rankOf(cardId) ?? 1) - 1]) ?? ''
    )
    const suit = $derived(suitOf(cardId))
    const major = $derived(majorOf(cardId))
    const majorStyle = $derived(drawnAsMajor(cardId))
    const royal = $derived(isRoyalty(cardId))
    const power = $derived(suit !== undefined ? suitIcon(suit) : undefined)
    // Only the majors are named: a minor card, pip or royal, reads by its number and suit.
    const name = $derived(
        power !== undefined ? '' : cardRules.cardName(cardId).replace(/^The /, '')
    )
    const tint = $derived(MINIMAL_TINTS[power ?? 'major'])
    // A colour `share` of the way from `from` to `color`.
    function mixed(from: string, color: string, share: number): string {
        const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
        return (
            '#' +
            [1, 3, 5]
                .map((at) =>
                    Math.round(channel(from, at) * (1 - share) + channel(color, at) * share)
                        .toString(16)
                        .padStart(2, '0')
                )
                .join('')
        )
    }
    // The card's pale parts and its dark ones: the card pale and its drawing dark, or, on a
    // negative face, the other way round. A wash colours the pale parts.
    const pale = $derived(
        look.colour === 'wash' ? mixed(colors.card, tint, look.wash) : colors.card
    )
    const paper = $derived(look.negative ? colors.ink : pale)
    const figure = $derived(look.negative ? pale : colors.ink)
    // A negative face's pale edge: a line this wide just inside the card's edge.
    const EDGE_LINE = 2.4
    // A suit drawn as its coin is: the coin's drawing in its ink lines, uncoloured, drawn heavier
    // as it is drawn larger, as near royalty's ring as the others.
    const coinEmblem = (kind: SuitIcon): Emblem => {
        const rod = kind === 'rod'
        const grown = SUIT_SCALE[kind]
        const transform = (part: IconPart) =>
            `translate(50 50) scale(${2.7 * grown}) translate(-12 -12) ${part.transform ?? ''}`
        return SUIT_ICONS[kind].flatMap((part, index): EmblemPart[] => {
            const width = part.width ?? LINE
            // The rod's stick is narrow: its outline and cut end alone are drawn heavier, and
            // outward, keeping the stick's inside clear; its leaves stay lighter, and its vein and
            // grain as fine as the sword's ridge.
            const outline =
                rod &&
                index >= ROD_SPRIG_PARTS &&
                part.fill !== undefined &&
                part.stroke !== undefined
            const weight = width < LINE ? 1.5 : rod ? (outline ? 1.85 : 1.4) : 2.3
            const line = (width * LINE_SCALE * weight) / grown
            if (outline)
                return [
                    {
                        d: part.d,
                        transform: transform(part),
                        parts: { stroke: part.stroke, width: line * 2 }
                    },
                    { d: part.d, transform: transform(part), parts: { fill: part.fill, width: 0 } }
                ]
            return [
                {
                    d: part.d,
                    transform: transform(part),
                    parts: { fill: part.fill, stroke: part.stroke, width: line }
                }
            ]
        })
    }
    const emblem: Emblem = $derived(
        extra?.emblem ?? (power !== undefined ? coinEmblem(power) : MAJOR_EMBLEMS[major ?? 0])
    )
    // A major's emblem grown to fill about as much of the card as the rest, its lines kept.
    const grown = $derived(
        extra?.emblemScale ?? (major !== undefined ? MAJOR_SCALE[major] : undefined) ?? 1
    )

    // Where each part goes, upright or on a square tile, in the card's units.
    const between = (upright: number, onSquare: number) => upright + (onSquare - upright) * square
    const layout = $derived({
        number: -height / 2 + between(17, 15),
        emblem: emblemPlace(width, height),
        name: { y: height / 2 - between(14.5, 13.5), font: settledIndexSize(square) },
        inset: between(10, 9)
    })
    // The name as large as fits across the card, at about this width per letter of the font: the
    // longest (Wheel of Fortune) to within about 6 of the card's sides.
    const nameFont = $derived(Math.min(layout.name.font, (width * 0.986) / (name.length * 0.56)))
    // A major's numeral over its emblem is as large as its name. A minor's number is as large as
    // a major's numeral, level with it, set in from the top right corner as far as it is from the
    // top, clear of the coins down the left, and again upside down in the bottom left, as a
    // playing card's index.
    // The player may have either larger (numberLook): each grows down from where its top stands.
    const settledFont = $derived(majorStyle ? nameFont : layout.name.font)
    // A long name's small numeral grows as much as the rest.
    const grownFont = $derived(settledFont + (numberLook.size - 1) * layout.name.font)
    // The widths of the bold sans's letters, as shares of its size.
    const LETTERS: Record<string, number> = { I: 0.278, V: 0.667, X: 0.667, '0': 0.556 }
    const numeral = $derived.by(() => {
        const share = [...mark].reduce((sum, letter) => sum + (LETTERS[letter] ?? 0.611), 0)
        const coinRight =
            !drawCoins && !coins
                ? -width / 2
                : coins?.[0]
                  ? coins[0].x + coinRadius()
                  : -width / 2 + radius * 2.35
        return numeralSpot(grownFont, share, {
            left: (slots.length ? coinRight : -width / 2) + 3,
            right: width / 2 - 7
        })
    })
    const number = $derived.by(() => {
        const font = majorStyle ? numeral.font : grownFont
        return {
            font,
            middle: grownMiddle(layout.number, settledFont, font / settledFont),
            // Upright at the card's foot, its foot as far in as its top is turned.
            footLine: height / 2 - (layout.number + height / 2 + (0.36 - 0.698) * settledFont)
        }
    })

    function paint(part: EmblemPart, thin = 1) {
        const ink = figure
        const card = paper
        if (part.parts) {
            // A coin's drawing: its ink and lines kept, its colours and paper left the card's.
            const tone = (value: string | undefined) =>
                value === undefined || value === 'none' ? 'none' : value === 'ink' ? ink : card
            return {
                fill: tone(part.parts.fill),
                stroke: tone(part.parts.stroke),
                'stroke-width': part.parts.width
            }
        }
        const color = part.cut ? card : ink
        return part.stroke
            ? { fill: 'none', stroke: color, 'stroke-width': part.stroke / thin }
            : { fill: color, stroke: 'none' }
    }

    // Text a few pixels tall drifts on phones; set it large and scaled down.
    const TEXT_SCALE = 0.1
    const FONT = "'Helvetica Neue', Helvetica, Arial, 'Liberation Sans', sans-serif"
</script>

{#snippet numberText(anchor: 'start' | 'middle' | 'end', dy: number)}
    <text
        text-anchor={anchor}
        dy={dy * 10}
        font-size={number.font * 10}
        font-family={FONT}
        font-weight="700"
        fill={figure}>{mark}</text
    >
{/snippet}

<rect x={-width / 2} y={-height / 2} {width} {height} rx={corner} fill={paper}></rect>
{#if look.negative}
    <rect
        x={-width / 2 + EDGE_LINE / 2}
        y={-height / 2 + EDGE_LINE / 2}
        width={width - EDGE_LINE}
        height={height - EDGE_LINE}
        rx={Math.max(corner - EDGE_LINE / 2, 1)}
        fill="none"
        stroke={figure}
        stroke-width={EDGE_LINE}
    ></rect>
{/if}

<g transform="translate(0 {layout.emblem.y}) scale({layout.emblem.size / 100}) translate(-50 -50)">
    {#if suit !== undefined && royal}
        <circle
            cx="50"
            cy="50"
            r={RING.radius}
            fill="none"
            stroke={figure}
            stroke-width={RING.width}
        ></circle>
    {/if}
    <g transform="translate(50 50) scale({grown}) translate(-50 -50)">
        {#each emblem as part, index (index)}
            <path
                d={part.d}
                transform={part.transform}
                stroke-linecap="round"
                stroke-linejoin="round"
                {...paint(part, grown)}
            ></path>
        {/each}
    </g>
    {#if royal}
        {#each RING_CROWN as part, index (index)}
            <path d={part.d} transform={part.transform} stroke-linejoin="round" {...paint(part)}
            ></path>
        {/each}
    {/if}
</g>

{#if !majorStyle}
    {#each ['top', 'foot'] as corner (corner)}
        {@const upright = corner === 'foot' && numberLook.upright}
        <g
            transform={upright
                ? `translate(${layout.inset - width / 2} ${number.footLine}) scale(${TEXT_SCALE})`
                : `rotate(${corner === 'foot' ? 180 : 0}) translate(${width / 2 - layout.inset} ${number.middle}) scale(${TEXT_SCALE})`}
        >
            {@render numberText(upright ? 'start' : 'end', upright ? 0 : number.font * 0.36)}
        </g>
    {/each}
{:else}
    <g transform="translate({numeral.x} {number.middle}) scale({TEXT_SCALE})">
        {@render numberText('middle', number.font * 0.36)}
    </g>
{/if}

{#if name}
    <g transform="translate(0 {layout.name.y}) scale({TEXT_SCALE})">
        <text
            text-anchor="middle"
            dy={nameFont * 0.36 * 10}
            font-size={nameFont * 10}
            font-family={FONT}
            font-weight="700"
            letter-spacing={-nameFont * 0.02 * 10}
            fill={figure}>{name}</text
        >
    </g>
{/if}

{#if drawCoins}
    {#each slots as kind, index (index)}
        {@const at = coins?.[index] ?? {
            x: -width / 2 + radius * 1.35,
            y: -height / 2 + radius * 1.35 + index * radius * 2.05
        }}
        <PowerCoin
            {kind}
            x={at.x}
            y={at.y}
            r={coins ? coinRadius() : radius}
            thickness={coins ? coinLook.thickness : 0}
            {table}
        />
    {/each}
{/if}
