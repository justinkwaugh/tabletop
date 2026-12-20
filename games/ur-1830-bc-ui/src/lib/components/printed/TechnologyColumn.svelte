<script lang="ts" module>
    export const TECHNOLOGY_WIDTH = 250
</script>

<script lang="ts">
    import { CentralShift, centredBaseline } from '$lib/utils/textBaseline.js'
    import {
        ERAS,
        ERA_DEFINITIONS,
        Era,
        KINGDOMS,
        KingdomId,
        OWNER_YIELD,
        WaterworkKind,
        availableEra,
        isLimitedEra,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import WaterworkToken from '../board/WaterworkToken.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OrderAnimator } from '$lib/animators/orderAnimator.svelte.js'

    // The technology down the left of the board: the order the states develop in (the coming
    // one until development begins), each place taken by a tile in the state's colour with its land cut out of the map, then a tile for
    // each era. A tile holds the era's card (reservoir, pump and diggers with their prices), the
    // three figures the era sets beside it (an area's yield, the owner's share, the rain on each
    // river), and what the era's dawn brings. The era on sale is lit; spent eras fade back.
    let { gameState, height }: { gameState: UrGameState; height: number } = $props()

    const WIDTH = TECHNOLOGY_WIDTH
    const GROUND = '#764744'
    const TILE = '#6b3e3b'
    const BAND = '#5a3230'
    const RED = '#e0645a'
    const LIT = '#c9483f'
    const CREAM = '#f6e6cf'
    const INK = '#2b2420'
    const ROMAN = ['I', 'II', 'III', 'IV', 'M']

    const MARGIN = 8
    const TILE_WIDTH = WIDTH - 2 * MARGIN
    const ORDER_TOP = 10
    const PLACE = 34
    const PLACE_PITCH = 38
    const PLACES_X = (WIDTH - (6 * PLACE_PITCH - (PLACE_PITCH - PLACE))) / 2
    const PLACES_Y = ORDER_TOP + 20
    const TILES_TOP = 80

    // The order of development, as it stands before development and as it is during it.
    const order = new OrderAnimator(getGameSession(), PLACE_PITCH)

    const HEADER = 24
    const CARD = { x: 8, y: HEADER + 6, width: 166, height: 74 }
    const BODY = CARD.y + CARD.height + 8
    // Under the card stack, the era's notes, centred in their own space.
    const STACK_BOTTOM = CARD.y + CARD.height + 5
    const NOTES_PAD = 7
    const NOTE_LINE = 15
    const FIGURES_X = CARD.x + CARD.width + (TILE_WIDTH - CARD.x - CARD.width) / 2
    const ROW_Y = [CARD.y + 14, CARD.y + 37, CARD.y + 60]

    // What happens as each era dawns.
    const NOTES: Partial<Record<Era, string[]>> = {
        [Era.Three]: ['1+1 diggers leave · assimilation possible'],
        [Era.Four]: ['2 diggers leave ·', 'independent nations disappear'],
        [Era.Millennium]: ['3 diggers leave']
    }

    const PAPER = '#f8eedb'
    // The waterwork pictograms on the cards, in a neutral clay.
    const TOKEN = '#d2b48c'
    const PAPER_EDGE = '#e6d6b8'
    const CARD_LINE = '#5a3a30'
    const RULE = '#c19a78'

    // A card's three lines, with what each costs.
    function cardLines(definition: (typeof ERA_DEFINITIONS)[Era]) {
        return [
            {
                kind: 'reservoir',
                name: 'Reservoir',
                figure: definition.reservoir.capacity,
                price: definition.reservoir.price
            },
            {
                kind: 'pump',
                name: 'Pump',
                figure: definition.pump.reach,
                price: definition.pump.price
            },
            {
                kind: 'diggers',
                name: 'Diggers',
                figure: definition.crew.label,
                price: definition.crew.price
            }
        ]
    }

    const current = $derived(availableEra(gameState))

    // The dots on each card line run from the end of its name and figure to the start of its
    // price, measured once the card's fonts have loaded. Measured in the card's own units, so the
    // board's zoom leaves them be. (A paper halo round the letters over a full-width row of dots
    // would save measuring, but WebKit paints letter-spaced text a letter at a time and each
    // letter's halo covers part of the one before.)
    const LEADER_GAP = 5
    const LINE_FONTS = [
        '600 10.5px "Ur Cinzel"',
        '700 17px "Ur Garamond"',
        '600 16px "Ur Garamond"'
    ]
    let leaders: Record<string, { from: number; to: number }> = $state({})

    function measureLeader(key: string) {
        return (line: SVGGElement) => {
            let attached = true
            const fit = () => {
                const [name, price] = line.querySelectorAll('text')
                if (!attached || !name || !price) return
                const named = name.getBBox()
                leaders[key] = {
                    from: named.x + named.width + LEADER_GAP,
                    to: price.getBBox().x - LEADER_GAP
                }
            }
            fit()
            const fonts = line.ownerDocument.fonts
            void Promise.all(LINE_FONTS.map((font) => fonts.load(font))).then(fit, fit)
            return () => {
                attached = false
            }
        }
    }

    // Tiles are as tall as they need; what is left of the column is shared out between them.
    const tiles = $derived.by(() => {
        const heights = ERAS.map((era) => {
            const notes = NOTES[era]?.length ?? 0
            return notes ? STACK_BOTTOM + 2 * NOTES_PAD + notes * NOTE_LINE : BODY
        })
        const room = height - TILES_TOP - MARGIN - heights.reduce((sum, h) => sum + h, 0)
        const gap = Math.max(6, room / (ERAS.length - 1))
        let y = TILES_TOP
        return ERAS.map((era, index) => {
            const tile = { era, index, y, height: heights[index] }
            y += heights[index] + gap
            return tile
        })
    })

    const FIGURES = [
        { symbol: 'ur-tech-yield', dy: 0, light: false },
        { symbol: 'ur-tech-share', dy: 0, light: true },
        { symbol: 'ur-tech-rain', dy: 2.5, light: false }
    ]
</script>

<svg
    width={WIDTH}
    {height}
    viewBox="0 0 {WIDTH} {height}"
    class="block"
    role="img"
    aria-label="Technology"
>
    <defs>
        <!-- An area's yield, the owner's share and the rain on a river, as the board marks them -->
        <symbol id="ur-tech-yield" viewBox="-12 -12 24 24">
            <rect
                x="-11"
                y="-11"
                width="22"
                height="22"
                rx="1.5"
                fill="#e8913f"
                stroke="#3a1f14"
                stroke-width="1.1"
            ></rect>
        </symbol>
        <symbol id="ur-tech-share" viewBox="-12 -12 24 24">
            <path
                d="M0,-11.5 l10,5.75 v11.5 l-10,5.75 l-10,-5.75 v-11.5 z"
                fill="#8a57b8"
                stroke="#3a1f14"
                stroke-width="1.1"
            ></path>
        </symbol>
        <symbol id="ur-tech-rain" viewBox="-12 -12 24 24">
            <path
                d="M0,-12 c-5.5,8 -9,11.5 -9,15.5 a9,9 0 0 0 18,0 c0,-4 -3.5,-7.5 -9,-15.5 z"
                fill="#5aa0dc"
                stroke="#3a1f14"
                stroke-width="1.1"
            ></path>
        </symbol>
    </defs>

    <rect width={WIDTH} {height} fill={GROUND}></rect>

    <!-- The order the states develop in: an hourglass in each state's place -->
    <text x={WIDTH / 2} y={ORDER_TOP + 9} text-anchor="middle" class="caption" fill={CREAM}
        >Order of development</text
    >
    <!-- The six places, numbered, under the states that take them -->
    {#each [0, 1, 2, 3, 4, 5] as place (place)}
        {@const x = PLACES_X + place * PLACE_PITCH}
        <rect
            {x}
            y={PLACES_Y}
            width={PLACE}
            height={PLACE}
            rx="3"
            fill={TILE}
            stroke={RED}
            stroke-width="1.3"
        ></rect>
        <text
            x={x + PLACE / 2}
            y={centredBaseline(PLACES_Y + PLACE / 2, 17, CentralShift.garamond)}
            text-anchor="middle"
            class="place"
            fill={RED}>{place + 1}</text
        >
    {/each}
    <!-- Each state in its place: its colour, with its land cut out of the map -->
    <g {@attach order.attach}>
        {#each order.tiles as tile (tile.kingdomId)}
            {@const shape = stateShape(tile.kingdomId)}
            <g
                transform="translate({PLACES_X + tile.place * PLACE_PITCH + PLACE / 2} {PLACES_Y +
                    PLACE / 2})"
            >
                <g {@attach order.tile(tile.kingdomId)}>
                    <title>{KINGDOMS[tile.kingdomId].name}</title>
                    <rect
                        x={-PLACE / 2}
                        y={-PLACE / 2}
                        width={PLACE}
                        height={PLACE}
                        rx="3"
                        fill={StateColor[tile.kingdomId]}
                        stroke="#1c120c"
                        stroke-opacity="0.55"
                        stroke-width="1"
                    ></rect>
                    <svg
                        x={4 - PLACE / 2}
                        y={4 - PLACE / 2}
                        width={PLACE - 8}
                        height={PLACE - 8}
                        viewBox={shape.viewBox}
                        aria-hidden="true"
                    >
                        <path
                            d={shape.outline}
                            fill={StateInk[tile.kingdomId]}
                            stroke={StateInk[tile.kingdomId]}
                            stroke-width="10"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                </g>
            </g>
        {/each}
    </g>

    {#each tiles as tile (tile.era)}
        {@const definition = ERA_DEFINITIONS[tile.era]}
        {@const left = isLimitedEra(tile.era) ? gameState.cardsLeft[tile.era] : undefined}
        {@const spent = left === 0}
        {@const lit = tile.era === current}
        {@const values = [definition.yieldPerArea, OWNER_YIELD, definition.waterPerRiver]}
        <g transform="translate({MARGIN} {tile.y})" opacity={spent ? 0.5 : 1}>
            <!-- The tile, its band with the era and the cards left -->
            <rect width={TILE_WIDTH} height={tile.height} rx="3" fill={TILE}></rect>
            <path
                d="M0,{HEADER} V3 a3,3 0 0 1 3,-3 H{TILE_WIDTH - 3} a3,3 0 0 1 3,3 V{HEADER} Z"
                fill={lit ? LIT : BAND}
            ></path>
            <rect
                width={TILE_WIDTH}
                height={tile.height}
                rx="3"
                fill="none"
                stroke={lit ? CREAM : RED}
                stroke-width={lit ? 2.5 : 1.2}
            ></rect>
            <text
                x="10"
                y={centredBaseline(HEADER / 2 + 1, 15, CentralShift.cinzel)}
                class="era"
                fill={CREAM}>{ROMAN[tile.index]}</text
            >
            {#if definition.cards === undefined || spent}
                <text
                    x={TILE_WIDTH - 10}
                    y={centredBaseline(HEADER / 2 + 1, 13.5, CentralShift.garamond)}
                    text-anchor="end"
                    class="count"
                    fill={CREAM}>{definition.cards === undefined ? 'unlimited' : 'none left'}</text
                >
            {/if}

            {#if spent}
                <rect
                    x={CARD.x}
                    y={CARD.y}
                    width={CARD.width}
                    height={CARD.height}
                    rx="3"
                    fill="none"
                    stroke={CREAM}
                    stroke-opacity="0.6"
                    stroke-width="1.2"
                    stroke-dasharray="4 4"
                ></rect>
            {:else}
                <!-- The stack: the edge of each card under the top one -->
                {#each [2, 1] as under (under)}
                    {#if left === undefined || left > under}
                        <rect
                            x={CARD.x + under * 2.5}
                            y={CARD.y + under * 2.5}
                            width={CARD.width}
                            height={CARD.height}
                            rx="3"
                            fill={PAPER_EDGE}
                            stroke={CARD_LINE}
                            stroke-width="0.9"
                        ></rect>
                    {/if}
                {/each}
                <!-- The card: paper with a fine rule inside its edge -->
                <rect
                    x={CARD.x}
                    y={CARD.y}
                    width={CARD.width}
                    height={CARD.height}
                    rx="3"
                    fill={PAPER}
                ></rect>

                <!-- Each line: its piece, its name and figure, dots leading to its price -->
                {#each cardLines(definition) as line, row (line.kind)}
                    {@const y = ROW_Y[row]}
                    {@const key = `${tile.era}-${line.kind}`}
                    {@const leader = leaders[key]}
                    {#if leader && leader.to > leader.from}
                        <line
                            x1={leader.from}
                            y1={y + 4}
                            x2={leader.to}
                            y2={y + 4}
                            stroke={RULE}
                            stroke-width="1.3"
                            stroke-linecap="round"
                            stroke-dasharray="0.1 3.4"
                        ></line>
                    {/if}
                    <g transform="translate({CARD.x + 17} {y})">
                        {#if line.kind === 'reservoir' || line.kind === 'pump'}
                            <!-- Its token on the map -->
                            <WaterworkToken
                                x={0}
                                y={0}
                                kind={line.kind === 'reservoir'
                                    ? WaterworkKind.Reservoir
                                    : WaterworkKind.Pump}
                                fill={TOKEN}
                                ink={INK}
                                scale={0.38}
                            />
                        {:else}
                            <!-- A spade -->
                            <path
                                d="M0,-9 v10.5 M-2.6,-9 h5.2 M-3,1.5 h6 v2.2 q0,3.4 -3,4.6 q-3,-1.2 -3,-4.6 z"
                                fill={INK}
                                stroke={INK}
                                stroke-width="1.3"
                                stroke-linejoin="round"
                            ></path>
                        {/if}
                    </g>
                    <g {@attach measureLeader(key)}>
                        <text x={CARD.x + 30} y={y + 4.5} class="line-name"
                            >{line.name}<tspan class="line-figure" dx="4">{line.figure}</tspan
                            ></text
                        >
                        <text
                            x={CARD.x + CARD.width - 11}
                            y={y + 4.5}
                            text-anchor="end"
                            class="line-price">{line.price}</text
                        >
                    </g>
                {/each}
                <rect
                    x={CARD.x + 3.5}
                    y={CARD.y + 3.5}
                    width={CARD.width - 7}
                    height={CARD.height - 7}
                    rx="1.5"
                    fill="none"
                    stroke={RULE}
                    stroke-width="0.8"
                ></rect>
                <rect
                    x={CARD.x}
                    y={CARD.y}
                    width={CARD.width}
                    height={CARD.height}
                    rx="3"
                    fill="none"
                    stroke={CARD_LINE}
                    stroke-width="1"
                ></rect>
            {/if}

            <!-- Cards left in the stack, on its corner: the column's most read figure, large enough for a phone -->
            {#if definition.cards !== undefined && !spent}
                <g class="cards-left" transform="translate({CARD.x + CARD.width} {CARD.y})">
                    <title>{left} of {definition.cards} cards left</title>
                    <circle r="13" fill={LIT} stroke={CREAM} stroke-width="2"></circle>
                    <text
                        y={centredBaseline(0, 17, CentralShift.garamond)}
                        text-anchor="middle"
                        class="count-badge"
                        fill={CREAM}>{left}</text
                    >
                </g>
            {/if}
            <!-- The era's figures, beside the card, one to a card row -->
            {#each FIGURES as figure, row (figure.symbol)}
                <use
                    href="#{figure.symbol}"
                    x={FIGURES_X - 10}
                    y={ROW_Y[row] - 10}
                    width="20"
                    height="20"
                ></use>
                <text
                    x={FIGURES_X}
                    y={centredBaseline(ROW_Y[row] + figure.dy, 12.5, CentralShift.garamond)}
                    text-anchor="middle"
                    class="badge"
                    class:light={figure.light}>{values[row]}</text
                >
            {/each}

            {#each NOTES[tile.era] ?? [] as note, line (line)}
                <text
                    x={TILE_WIDTH / 2}
                    y={centredBaseline(
                        STACK_BOTTOM + NOTES_PAD + NOTE_LINE / 2 + line * NOTE_LINE,
                        13.5,
                        CentralShift.garamond
                    )}
                    text-anchor="middle"
                    class="note"
                    fill={CREAM}>{note}</text
                >
            {/each}
        </g>
    {/each}
</svg>

<style>
    .caption {
        font-family: 'Ur Cinzel', serif;
        font-weight: 600;
        font-size: 11px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        opacity: 0.8;
    }
    .place {
        font-family: 'Ur Garamond', serif;
        font-weight: 600;
        font-size: 17px;
    }
    .era {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 15px;
        letter-spacing: 0.06em;
    }
    .count {
        font-family: 'Ur Garamond', serif;
        font-style: italic;
        font-size: 13.5px;
        font-variant-numeric: oldstyle-nums;
        opacity: 0.9;
    }
    .count-badge {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 17px;
        font-variant-numeric: lining-nums;
    }
    .line-name {
        font-family: 'Ur Cinzel', serif;
        font-weight: 600;
        font-size: 10.5px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        fill: #6b4a3a;
    }
    .line-figure {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 17px;
        letter-spacing: 0;
        fill: #2b2420;
    }
    .line-price {
        font-family: 'Ur Garamond', serif;
        font-weight: 600;
        font-size: 16px;
        fill: #8a3f38;
        font-variant-numeric: oldstyle-nums;
    }
    .badge {
        font-family: 'Ur Garamond', serif;
        font-weight: 700;
        font-size: 12.5px;
        fill: #1c120c;
    }
    .badge.light {
        fill: #fbf3e4;
    }
    .note {
        font-family: 'Ur Garamond', serif;
        font-style: italic;
        font-size: 13.5px;
        font-variant-numeric: oldstyle-nums;
    }
</style>
