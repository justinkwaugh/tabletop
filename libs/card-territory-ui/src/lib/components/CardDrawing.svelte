<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Point } from '@tabletop/common'
    import { isMajor, rankOf } from '@tabletop/card-territory'
    import { cardRules, type CoinPlace, drawnAsMajor } from '../board/cardRules.js'
    import {
        BANNER_LETTERING as lettering,
        BANNER_OF_FONT,
        letteredWidth,
        loadBannerFonts,
        onceLettered,
        textWidth
    } from '../fonts/fonts.js'
    import { coinRadius, coinSlots } from '../board/coins.js'
    import { type SquareCut, cardArt } from '../board/squareCut.js'
    import { squareness } from '../board/geometry.js'
    import type { MinimalStyle } from '../board/emblems.js'
    import { minimalLook } from '../board/minimalLook.svelte.js'
    import MinimalFace from './MinimalFace.svelte'
    import CardBack from './CardBack.svelte'
    import PowerCoin, { type CoinTable } from './PowerCoin.svelte'
    import { coinLook } from '../board/coinLook.svelte.js'
    import {
        type CornerNumbers,
        grownMiddle,
        indexLook,
        indexMark,
        indexPlace,
        settledIndexSize
    } from '../board/indexFigures.js'
    import { centreMark } from '../board/centreNumeral.js'
    import { numberLook } from '../board/numberLook.svelte.js'
    import CentreNumeral from './CentreNumeral.svelte'

    // A card's face inside an SVG, centred on 0,0 and upright: the tarot art with the powers'
    // coins in its upper left corner, as the stickers go, or a minimal face (MinimalFace). A
    // square tile shows the middle of the art. On the board the coins stand at `coins`, where the
    // pyramids keep off them (board/coins.ts).
    let {
        cardId,
        width,
        height,
        plain = false,
        look = minimalLook,
        pipNames = true,
        indices,
        coins,
        table,
        drawCoins = true,
        place = 'board',
        crop
    }: {
        cardId: number
        width: number
        height: number
        plain?: boolean
        // How a minimal face is drawn: as in play unless given.
        look?: MinimalStyle
        // Whether a pip card, whose art has no name banner, gets one drawn; on a minimal face,
        // whether any minor card, pip or royal, is named.
        pipNames?: boolean
        // How a minor card's number is drawn in its corners on the tarot art, if it is (indexFigures).
        indices?: CornerNumbers
        coins?: readonly Point[]
        // How the card lies on the table, so a coin's edge shows towards the viewer.
        table?: CoinTable
        // Whether its coins are drawn with it, or by the board over the marks on the table.
        drawCoins?: boolean
        // Where the card is, for the coins it shows there (CoinPlace).
        place?: CoinPlace
        // A square tile's cut of its art in place of the settled one (board/squareFocus.ts), as
        // the dev harness's /crop page sets it.
        crop?: SquareCut
    } = $props()

    const uid = $props.id()
    loadBannerFonts(cardRules.banner)
    const slots = $derived(coinSlots(cardId, place))
    const radius = $derived(Math.min(width, height) * 0.11)
    const corner = $derived(Math.min(width, height) * 0.06)
    // 0 on a tarot card, 1 on a square tile, between on a card changing shape as it flies.
    const shape = $derived(squareness(width, height))
    // The art drawn at its own 7:12, covering the card. A square tile cuts a square from inside
    // its black frame around the card's own focus (board/squareCut.ts).
    const art = $derived(cardArt(cardId, width, height, crop))
    // On the board the name is in a band along the foot of the card, which its pyramids keep
    // clear of (board/coins.ts). The tarot art prints one on the majors, royalty and aces, which
    // the board draws in its place on a square tile, whose crop leaves it out; the board draws
    // one like it on the other pips if asked.
    const rank = $derived(rankOf(cardId) ?? 0)
    const printedBanner = $derived(isMajor(cardId) || rank === 1 || rank > 10)
    // A title's extra card's art leaves its banner blank, and it is always named.
    const extra = $derived(cardRules.extraCard(cardId))
    // A major's is drawn over its art's too, for its numeral to stand in it.
    const bannerNumeral = $derived(drawnAsMajor(cardId) && numberLook.bannerNumerals)
    const drawnBanner = $derived(
        printedBanner ? shape > 0 || bannerNumeral : extra !== undefined || pipNames
    )
    // Changing shape, a drawn banner in place of the art's own comes in as the art's goes.
    const bannerShown = $derived(printedBanner && !bannerNumeral ? shape : 1)
    // The drawn banner is the art's own, measured on its scans in the art's pixels (400 across):
    // a pale band inside the black frame, whose lines run 12.5 in from the art's sides and foot,
    // under a line 61.5 up from the foot, lettered in bold capitals some 29 tall, centred 36 up
    // from the foot, with a small "of". A square
    // tile, cropped inside the frame, has it across its whole foot under the line alone.
    // On a card changing shape, the banner moves between the two, the tarot one with its art.
    const px = $derived(width / 400)
    const banner = $derived.by(() => {
        const artPx = art.width / 400
        const tarot = {
            x: art.x + 12.5 * artPx,
            y: art.y + art.height - 61.5 * artPx,
            width: art.width - 25 * artPx,
            height: 49 * artPx,
            middle: art.y + art.height - 36 * artPx,
            font: 41 * artPx
        }
        const square = {
            x: -width / 2,
            y: height / 2 - 50 * px,
            width,
            height: 50 * px + corner,
            middle: height / 2 - 24 * px,
            font: 41 * px
        }
        const mix = (key: keyof typeof tarot) => tarot[key] + (square[key] - tarot[key]) * shape
        return {
            x: mix('x'),
            y: mix('y'),
            width: mix('width'),
            height: mix('height'),
            middle: mix('middle'),
            font: mix('font'),
            line: 3 * px
        }
    })
    // The space after each letter of a name, as a share of its size.
    const LETTER_SPACE = 0.06
    // The banner's ground, printed as the art's is: a tile cut from the art's banner at the art's
    // own scale.
    const groundTile = $derived({ width: 112 * (art.width / 400), height: 64 * (art.width / 400) })
    // A major's numeral, which a square tile's cut of its art leaves out, is lettered at the
    // banner's left, set off from the name by its margins alone, at NUMERAL_SIZE of the name's
    // size.
    const NUMERAL_SIZE = 0.8
    // Drawn larger at the card's top (CentreNumeral), as a pip's may be too, it is left out of the
    // banner, unless the player has it there on every card.
    const numeralText = $derived(centreMark(cardId, numberLook.namedNumerals) ?? '')
    const topNumeral = $derived(numberLook.largeNumerals)
    const numeralShown = $derived(
        bannerNumeral || (drawnAsMajor(cardId) && shape > 0 && !topNumeral)
    )
    // The right edge of the coin in the top corner, which the numeral keeps clear of.
    const coinRight = $derived(
        slots.length === 0
            ? -width / 2
            : coins?.[0]
              ? coins[0].x + coinRadius()
              : -width / 2 + radius * 2.35
    )
    // The Fool's 0 as the art letters it: an upright oval as tall as the capitals, heavy at its
    // sides, lettered as a capital O narrowed, as an old-style figure would sit low and small.
    const numeralGlyph = $derived(numeralText === '0' ? 'O' : numeralText)
    const numeralSqueeze = $derived(numeralText === '0' ? 0.8 : 1)
    // At the banner's left, a column as wide as the numeral as drawn, with a small, even margin
    // either side of it.
    let numeralDrawn = $state(0)
    const NUMERAL_MARGIN = 8
    // The room a name keeps clear at either end of the banner, in the art's pixels, clear of the
    // card's dark edge besides: a long name is squeezed to keep it, as the art's never reach its
    // banner's ends.
    const NAME_MARGIN = 15
    // And between a numeral and the name: a word's space, as the art sets them apart.
    const NUMERAL_GAP = 16
    // The card's dark edge takes some of the column's left margin from view: it is given back,
    // so the numeral looks as far from the edge as from the column's other side.
    const edgeLine = $derived(Math.max(1, corner * 0.18))
    const numeralLeft = $derived(NUMERAL_MARGIN * px + edgeLine)
    const numeralColumn = $derived(
        numeralShown
            ? (numeralDrawn || banner.font * NUMERAL_SIZE * 0.72 * numeralText.length) +
                  numeralLeft +
                  NUMERAL_MARGIN * px
            : 0
    )
    // Where the name may run: from the banner's start, or just past a numeral's column (whose
    // own margin sets it off), to its end, and its middle.
    const nameSpan = $derived.by(() => {
        const end = NAME_MARGIN * px + edgeLine / 2
        const start = numeralColumn > 0 ? numeralColumn + NUMERAL_GAP * px : end
        const room = banner.width - start - end
        return { room, middle: banner.x + start + room / 2 }
    })
    // Where the numeral's middle stands in its column.
    const numeralMiddle = $derived(
        numeralLeft + (numeralColumn - numeralLeft - NUMERAL_MARGIN * px) / 2
    )
    // The numeral's width as drawn, measured once the fonts have loaded.
    function measureNumeral(text: SVGTextElement) {
        const measure = () => {
            const width = letteredWidth(numeralGlyph, banner.font, () =>
                text.getComputedTextLength()
            )
            numeralDrawn = width * textScale * numeralSqueeze
        }
        measure()
        return onceLettered(measure)
    }
    // The art's full stop: an inked dot a little wider than the letters' stems, raised a little
    // off the line, a space after the name, never quite the same twice: the lettering's own stop,
    // drawn larger, its size, the space added and the lift (as shares of the name's size)
    // varying a little from card to card, the same each time a card is drawn.
    const stop = $derived.by(() => {
        let seed = (cardId + 7) * 2654435761
        const vary = () => {
            seed = (seed ^ (seed >>> 15)) * 2246822507
            seed = (seed ^ (seed >>> 13)) * 3266489909
            return (((seed ^ (seed >>> 16)) >>> 0) / 4294967296) * 2 - 1
        }
        return {
            size: 1.35 + vary() * 0.11,
            gap: -0.02 + vary() * 0.05,
            rise: 0.012 + vary() * 0.012
        }
    })
    // The name's letters, its J drawn as the art draws it, sitting on the line as tall as the
    // capitals: the lettering's J, whose tail drops below the line (off a square tile's foot),
    // drawn smaller and lifted by its tail's depth, the letters after it set back down. As
    // shares of the name's size.
    const J_SIZE = 0.76
    const J_LIFT = 0.17
    // The weight its strokes lose drawn smaller, given back as ink round them: a capital's stem
    // is about a tenth of the lettering's size, and loses a quarter of it.
    const J_INK = 0.024
    // And the room it loses drawn smaller, given back before the letter after it.
    const J_ROOM = 0.06
    // Its Q too, an O with a short tail kicked out from the foot of its bowl, where the
    // lettering's own Q sweeps far under the next letter: the lettering's O, and over it (once
    // the name is laid out, wherever its O has landed) the lettering's comma turned about,
    // smaller and flatter. As shares of the name's size: how far in from the O's right edge the
    // tail starts, how high, its width, how far it is drawn across and up, and its turn
    // (anticlockwise, in degrees).
    const Q_TAIL = { in: 0.38, up: 0.03, width: 0.22, across: 0.9, tall: 0.8, turn: 45 }
    let qTails: { x: number }[] = $state([])
    function measureTails(text: SVGTextElement) {
        qTails = qPlaces.flatMap((index) => {
            if (index >= (text.textContent?.length ?? 0)) return []
            const box = text.getExtentOfChar(index)
            return [{ x: box.x + box.width }]
        })
    }
    function lettered(words: string): {
        text: string
        size?: number
        dx?: number
        dy?: number
        ink?: number
    }[] {
        let lifted = false
        return words
            .replace(/Q/g, 'O')
            .split(/(J)/)
            .filter((part) => part !== '')
            .map((part) => {
                if (part === 'J') {
                    const back = lifted ? J_LIFT : 0
                    lifted = true
                    return { text: part, size: J_SIZE, dy: back - J_LIFT, ink: J_INK }
                }
                const after = lifted
                lifted = false
                return after ? { text: part, dx: J_ROOM, dy: J_LIFT } : { text: part }
            })
    }
    const bannerWords = $derived.by(() => {
        const [named, after] = cardRules.cardName(cardId).toUpperCase().split(' OF ')
        return { before: named, after }
    })
    // Where each Q's O stands in the laid-out name, by its letter's place in it.
    const qPlaces = $derived.by(() => {
        const { before, after } = bannerWords
        const laid = before + (after !== undefined ? ` of ${after}` : '')
        return [...laid].flatMap((letter, index) => (letter === 'Q' ? [index] : []))
    })
    // The small "of" is the art's own, in a font of its two letters (BANNER_OF_FONT), its o on the
    // line and its f's tail below it. It sits low, so a letter with room at its foot has it closer
    // (as shares of the name's size).
    const OF_SPACE: Record<string, number> = { T: -0.09 }
    // The letter before it brings a letter's space of its own, which the suit after it is given too.
    const ofFamily = `'${BANNER_OF_FONT}', Georgia, serif`
    const ofCloser = $derived(OF_SPACE[bannerWords.before.slice(-1)] ?? 0)
    const ofShift = $derived(
        `0 ${ofCloser * banner.font * 10} 0 ${LETTER_SPACE * banner.font * 10}`
    )
    // How wide the name is laid out, as a share of its size: its letters, the space after each, and
    // what moves them along.
    function nameWidth(): number {
        const { before, after } = bannerWords
        const words = (text: string) =>
            lettered(text).reduce(
                (sum, part) =>
                    sum +
                    textWidth(part.text, lettering.family) * (part.size ?? 1) +
                    part.text.length * LETTER_SPACE +
                    (part.dx ?? 0),
                0
            )
        const of =
            after === undefined
                ? 0
                : textWidth(' of ', ofFamily) + ofCloser + LETTER_SPACE + words(after)
        const end = words(' ') + textWidth('.', lettering.family) * stop.size + stop.gap
        return words(before) + of + end
    }
    // The banner's name keeps its own width, sized to the banner's height, and is squeezed only
    // when it would run past its room: by a scale, as WebKit does not squeeze text in several
    // parts to a textLength.
    let nameSqueeze = $state(1)
    const fitName: Attachment<SVGTextElement> = (text) => {
        const { before, after } = bannerWords
        const fit = () => {
            const width = letteredWidth(`${before} ${after}`, banner.font, () => {
                return nameWidth() * banner.font
            })
            nameSqueeze = width > nameSpan.room ? nameSpan.room / width : 1
            measureTails(text)
        }
        fit()
        return onceLettered(fit)
    }
    // Text a few pixels tall drifts on phones; set it large and scaled down.
    const textScale = 0.1

    // A minor card's number in its top right corner, as a playing card's index, and again in its bottom
    // left, turned, where a card in the fan, the next covering its right half, still shows it; not
    // there when a name banner at its foot names the card. Placed as the minimal faces' numbers
    // (MinimalFace) and lettered as the banners are (board/indexFigures).
    const indexText = $derived(indices ? indexMark(cardId, indices) : undefined)
    const index = $derived.by(() => {
        if (indexText === undefined) return undefined
        const between = (upright: number, onSquare: number) =>
            upright + (onSquare - upright) * shape
        const size = settledIndexSize(shape)
        return indexPlace(
            indexText,
            size * numberLook.size,
            width / 2 - between(10, 9),
            -height / 2 + grownMiddle(between(17, 15), size, numberLook.size),
            lettering.ink / 2
        )
    })
    const indexCorners = $derived(
        (drawnBanner || printedBanner ? (['top'] as const) : (['top', 'foot'] as const)).map(
            (corner) => ({
                corner,
                turn: corner === 'foot' && !numberLook.upright ? 180 : 0,
                side: corner === 'top' ? 1 : -1,
                ...indexLook(cardId, corner, shape > 0.5)
            })
        )
    )
    // SVGImageElement takes `decoding` as HTML images do, though Svelte's types leave it out.
    const ASYNC_DECODING: Record<string, string> = { decoding: 'async' }
</script>

{#if cardRules.faceDown(cardId)}
    <CardBack
        {width}
        {height}
        look={plain && cardRules.backEmblem ? (look.negative ? 'dark' : 'light') : 'tarot'}
    />
{:else if cardRules.face}
    <cardRules.face {cardId} {width} {height} dark={look.negative} />
{:else}
    <defs>
        <pattern
            id="{uid}-ground"
            patternUnits="userSpaceOnUse"
            x={banner.x}
            y={banner.y}
            width={groundTile.width}
            height={groundTile.height}
        >
            <image
                href={cardRules.banner?.groundUrl}
                width={groundTile.width}
                height={groundTile.height}
                preserveAspectRatio="none"
            ></image>
        </pattern>
        <clipPath id="{uid}-clip">
            <rect x={-width / 2} y={-height / 2} {width} {height} rx={corner}></rect>
        </clipPath>
    </defs>
    <rect x={-width / 2} y={-height / 2} {width} {height} rx={corner} fill="#e9dfc4"></rect>
    {#if plain}
        <MinimalFace
            {cardId}
            {width}
            {height}
            {corner}
            {coins}
            {look}
            {table}
            {drawCoins}
            {place}
        />
    {:else}
        <!-- Decoded off the frame: a card's art first drawn, as a card is drawn into the hand, would
         otherwise hold up the frame it first paints in (a 3x phone stalled 0.4 s on a draw).
         Drawn at its box, which is the art's own 7:12 (cardArt), and clipped to the card, rather
         than fitted by "slice", which browsers disagree on (docs/phone-rendering.md). -->
        <image
            {...ASYNC_DECODING}
            href={cardRules.artUrl(cardId)}
            x={art.x}
            y={art.y}
            width={art.width}
            height={art.height}
            preserveAspectRatio="none"
            clip-path="url(#{uid}-clip)"
        ></image>
        {#if topNumeral && numeralText}
            <CentreNumeral
                {cardId}
                mark={numeralText}
                {width}
                {height}
                scale={numberLook.size}
                {coinRight}
                {art}
                clip="{uid}-clip"
            />
        {/if}
        {#if drawCoins}
            {#each slots as kind, index (index)}
                {@const at = coins?.[index] ?? {
                    x: -width / 2 + radius * 1.35 + index * radius * 2.05,
                    y: -height / 2 + radius * 1.35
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
        {#if indexText && index}
            {#each indexCorners as { corner, turn, side, ink, edge, width: edgeWidth } (corner)}
                <g
                    class="index"
                    transform="translate({side * index.x} {side *
                        index.y}) rotate({turn}) scale({textScale})"
                >
                    {#each ['edge', 'ink'] as layer (layer)}
                        <text
                            x={index.textX * 10}
                            y={index.textY * 10}
                            font-size={index.font * 10}
                            font-family={lettering.family}
                            font-weight={lettering.weight}
                            fill={layer === 'edge' ? edge : ink}
                            stroke={layer === 'edge' ? edge : ink}
                            stroke-width={index.font *
                                (layer === 'edge' ? lettering.ink + edgeWidth * 2 : lettering.ink) *
                                10}
                            stroke-linejoin="round">{indexText}</text
                        >
                    {/each}
                </g>
            {/each}
        {/if}
        {#if coins && drawnBanner}
            <!-- Framed inside the tarot art's frame; on a square tile, cut inside it, under a line
             alone. -->
            <g clip-path="url(#{uid}-clip)" opacity={bannerShown < 1 ? bannerShown : undefined}>
                <rect
                    x={banner.x}
                    y={banner.y}
                    width={banner.width}
                    height={banner.height}
                    fill="url(#{uid}-ground)"
                    stroke={shape < 1 ? '#1c1512' : 'none'}
                    stroke-opacity={shape > 0 ? 1 - shape : undefined}
                    stroke-width={banner.line}
                ></rect>
                {#if shape > 0}
                    <line
                        x1={banner.x}
                        x2={banner.x + banner.width}
                        y1={banner.y}
                        y2={banner.y}
                        stroke="#1c1512"
                        stroke-opacity={shape < 1 ? shape : undefined}
                        stroke-width={banner.line}
                    ></line>
                {/if}
            </g>
            {#if numeralColumn > 0}
                <g opacity={shape < 1 && !bannerNumeral ? shape : undefined}>
                    <g
                        transform="translate({banner.x +
                            numeralMiddle} {banner.middle}) scale({textScale *
                            numeralSqueeze} {textScale})"
                    >
                        <text
                            text-anchor="middle"
                            {@attach measureNumeral}
                            dy={banner.font * NUMERAL_SIZE * 0.35 * 10}
                            font-size={banner.font * NUMERAL_SIZE * 10}
                            font-family={lettering.family}
                            font-weight={lettering.weight}
                            stroke={lettering.ink ? '#1c1512' : undefined}
                            stroke-width={banner.font * NUMERAL_SIZE * lettering.ink * 10}
                            stroke-linejoin="round"
                            fill="#1c1512">{numeralGlyph}</text
                        >
                    </g>
                </g>
            {/if}
            <g
                transform="translate({nameSpan.middle} {banner.middle +
                    banner.font * 0.35}) scale({textScale * nameSqueeze} {textScale})"
                opacity={bannerShown < 1 ? bannerShown : undefined}
            >
                <!-- Its baseline set by the group, as the letters' own shifts (a lifted J) would
                 otherwise stand in for a shift on the text. -->
                <text
                    text-anchor="middle"
                    font-size={banner.font * 10}
                    {@attach fitName}
                    font-family={lettering.family}
                    font-weight={lettering.weight}
                    stroke={lettering.ink ? '#1c1512' : undefined}
                    stroke-width={banner.font * lettering.ink * 10}
                    stroke-linejoin="round"
                    letter-spacing={banner.font * LETTER_SPACE * 10}
                    fill="#1c1512"
                    >{#each lettered(bannerWords.before) as part, index (index)}<tspan
                            font-size={part.size ? banner.font * part.size * 10 : undefined}
                            stroke={part.ink ? '#1c1512' : undefined}
                            stroke-width={part.ink
                                ? banner.font * (lettering.ink + part.ink) * 10
                                : undefined}
                            stroke-linejoin={part.ink ? 'round' : undefined}
                            dx={part.dx ? banner.font * part.dx * 10 : undefined}
                            dy={part.dy ? banner.font * part.dy * 10 : undefined}>{part.text}</tspan
                        >{/each}{#if bannerWords.after !== undefined}<tspan
                            font-family={ofFamily}
                            stroke="none"
                            letter-spacing="0"
                            dx={ofShift}>{' of '}</tspan
                        >{#each lettered(bannerWords.after) as part, index (index)}<tspan
                                font-size={part.size ? banner.font * part.size * 10 : undefined}
                                stroke={part.ink ? '#1c1512' : undefined}
                                stroke-width={part.ink
                                    ? banner.font * (lettering.ink + part.ink) * 10
                                    : undefined}
                                stroke-linejoin={part.ink ? 'round' : undefined}
                                dx={part.dx ? banner.font * part.dx * 10 : undefined}
                                dy={part.dy ? banner.font * part.dy * 10 : undefined}
                                >{part.text}</tspan
                            >{/each}{/if}{' '}<tspan
                        font-size={banner.font * stop.size * 10}
                        dx={banner.font * stop.gap * 10}
                        dy={-banner.font * stop.rise * 10}>.</tspan
                    ></text
                >
                <!-- Each Q's tail, over the O it is lettered as. -->
                {#each qTails as tail, index (index)}
                    <g
                        transform="translate({tail.x -
                            banner.font * (Q_TAIL.in - Q_TAIL.width / 2) * 10} {-banner.font *
                            Q_TAIL.up *
                            10}) rotate({-Q_TAIL.turn}) scale({-Q_TAIL.across} {Q_TAIL.tall})"
                    >
                        <text
                            text-anchor="middle"
                            font-size={banner.font * 10}
                            font-family={lettering.family}
                            font-weight={lettering.weight}
                            stroke={lettering.ink ? '#1c1512' : undefined}
                            stroke-width={banner.font * lettering.ink * 10}
                            stroke-linejoin="round"
                            fill="#1c1512">,</text
                        >
                    </g>
                {/each}
            </g>
        {/if}
    {/if}
    <rect
        x={-width / 2}
        y={-height / 2}
        {width}
        {height}
        rx={corner}
        fill="none"
        stroke="rgb(30 20 10 / 0.55)"
        stroke-width={edgeLine}
    ></rect>
{/if}
