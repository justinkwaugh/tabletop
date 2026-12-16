<script lang="ts">
    import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
    import {
        Axis,
        CampaignKind,
        DRINK_OF_SQUARE,
        GOODS,
        HOUSE_SIZE,
        Side,
        Square,
        TILE_MIDDLE,
        TILE_SIZE,
        campaignCells,
        campaignFootprint,
        campaignTile,
        cellKey,
        gardenCells,
        hasDriveIn,
        rectCells,
        restaurantCells,
        sameCell,
        type Campaign,
        type Flight,
        type Good,
        type Goods
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { EdgeTarget } from '$lib/model/session.svelte.js'
    import {
        CAMPAIGN_ART,
        GARDEN_ART,
        DRINK_SOURCE_ART,
        GOOD_ART,
        GOOD_ASPECT,
        GOOD_STICKER_ART,
        GOOD_STICKER_ASPECT,
        HOUSE_ART
    } from '$lib/utils/art.js'
    import { placeTag, tieNote, wantedGoods } from '$lib/utils/deliveryTags.js'
    import { money } from '$lib/utils/staff.js'
    import {
        CAPS_SHIFT,
        DEMAND_RADIUS,
        GOOD_COLORS,
        MARGIN,
        SQUARE,
        TILE,
        between,
        boardSize,
        boxOf,
        center,
        corner,
        coverFromTop,
        demandSpots,
        printedTileSize
    } from '$lib/utils/geometry.js'

    let { viewScale = 1 }: { viewScale?: number } = $props()

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const board = $derived(session.board)
    const size = $derived(boardSize(board))
    const mapWidth = $derived(board.width * SQUARE)
    const mapHeight = $derived(board.height * SQUARE)
    const boardId = $props.id()

    type Ground = {
        roads: Point[]
        lots: Point[]
        drinks: { cell: Point; good: Good }[]
        lines: string[]
        bridges: { cell: Point; axis: Axis }[]
    }

    const ground: Ground = $derived.by(() => {
        const roads: Point[] = []
        const lots: Point[] = []
        const lines: string[] = []
        const bridges: { cell: Point; axis: Axis }[] = []
        for (let y = 0; y < board.height; y++) {
            for (let x = 0; x < board.width; x++) {
                const cell = { x, y }
                const square = board.square(cell)
                if (square !== Square.Road) {
                    if (square === Square.Empty) lots.push(cell)
                    continue
                }
                roads.push(cell)
                const over = board.overpass(cell)
                if (over !== undefined) bridges.push({ cell, axis: over })
                const from = center(cell)
                for (const next of board.roadLinks(cell)) {
                    if (next.y < y || (next.y === y && next.x < x)) continue
                    const to = center(next)
                    lines.push(`M${from.x} ${from.y}L${to.x} ${to.y}`)
                }
                const local = { x: x % TILE_SIZE, y: y % TILE_SIZE }
                const last = TILE_SIZE - 1
                const stub = (dx: number, dy: number) =>
                    lines.push(`M${from.x} ${from.y}l${(dx * SQUARE) / 2} ${(dy * SQUARE) / 2}`)
                if (local.x === TILE_MIDDLE && local.y === 0) stub(0, -1)
                if (local.x === TILE_MIDDLE && local.y === last) stub(0, 1)
                if (local.y === TILE_MIDDLE && local.x === 0) stub(-1, 0)
                if (local.y === TILE_MIDDLE && local.x === last) stub(1, 0)
            }
        }
        return {
            roads,
            lots,
            lines,
            bridges,
            drinks: board.drinkSources.map((source) => ({ cell: source.cell, good: source.good }))
        }
    })

    const houses = $derived(
        board.houses().map((house) => ({
            ...house,
            box: boxOf(house.cells),
            garden: house.gardenCells.length > 0 ? boxOf(house.gardenCells) : undefined,
            spots: demandSpots(
                boxOf(house.cells),
                house.gardenCells.length > 0 ? boxOf(house.gardenCells) : undefined
            ),
            demand: demandTokens(gameState.demand[String(house.house)])
        }))
    )

    function demandTokens(demand: Goods | undefined): Good[] {
        if (!demand) return []
        return GOODS.flatMap((good) => Array.from({ length: demand[good] }, () => good))
    }

    const restaurants = $derived(
        gameState.restaurants.map((restaurant) => ({
            ...restaurant,
            box: boxOf(restaurantCells(restaurant.cell)),
            chain: session.chain(restaurant.playerId),
            turn: degreesFromTopRight(restaurant.cell, restaurant.entrance),
            // A drive-in has a door at every other corner that faces a road as well.
            driveIn: board
                .entrances(restaurant, hasDriveIn(gameState, restaurant.playerId))
                .filter(
                    (entrance) =>
                        !sameCell(entrance, restaurant.entrance) &&
                        board.roadsBeside(entrance).length > 0
                )
                .map((entrance) => degreesFromTopRight(restaurant.cell, entrance))
        }))
    )

    const LOGO_INSET = 9

    function degreesFromTopRight(cell: Point, entrance: Point): number {
        const right = entrance.x > cell.x
        const bottom = entrance.y > cell.y
        if (right) return bottom ? 90 : 0
        return bottom ? 180 : 270
    }

    type ShownCampaign = {
        campaign: Campaign
        box: BoundingBox
        turned: boolean
        placedBy?: string
        width: number
        height: number
    }

    // Whose campaign it is matters only to its owner, so a tile wears its chain's color only for
    // the turn it was placed in.
    function placedBy(campaign: Campaign): { placedBy?: string } {
        return campaign.round === session.round
            ? { placedBy: session.chain(campaign.playerId).fill }
            : {}
    }

    const groundCampaigns: ShownCampaign[] = $derived(
        gameState.campaigns
            .filter((campaign) => campaign.cell !== undefined)
            .map((campaign) => {
                const tile = campaignTile(campaign.tile)
                return {
                    campaign,
                    box: boxOf(campaignCells(campaign)),
                    // A square tile covers the same squares either way, so it lies as printed
                    // and its number reads upright.
                    turned: tile.width !== tile.height && (campaign.turned ?? false),
                    ...placedBy(campaign),
                    width: tile.width,
                    height: tile.height
                }
            })
    )

    type Plane = {
        tile: number
        good: Good
        turns?: number
        placedBy?: string
        band: BoundingBox
        plaque: BoundingBox
        tag: BoundingBox
        sideways: boolean
        ghost: boolean
    }

    function planeOf(
        tileNumber: number,
        flight: Flight,
        good: Good,
        placedBy: string | undefined,
        turns: number | undefined,
        ghost: boolean
    ): Plane {
        const tile = campaignTile(tileNumber)
        const span = tile.width * SQUARE
        const start = flight.start * SQUARE
        const row = flight.axis === Axis.Row
        const band = row
            ? { x: 0, y: start, width: mapWidth, height: span }
            : { x: start, y: 0, width: span, height: mapHeight }
        const outside = flight.fromEnd ? (row ? mapWidth : mapHeight) + 1 : 1 - MARGIN
        const plaque = row
            ? { x: outside, y: start + 1, width: PLAQUE, height: span - 2 }
            : { x: start + 1, y: outside, width: span - 2, height: PLAQUE }
        return {
            tile: tileNumber,
            good,
            band,
            plaque,
            tag: {
                x: plaque.x,
                y: plaque.y + plaque.height - PLAQUE,
                width: PLAQUE,
                height: PLAQUE
            },
            sideways: row && tile.width > 1,
            ghost,
            ...(placedBy !== undefined ? { placedBy } : {}),
            ...(turns !== undefined ? { turns } : {})
        }
    }

    const PLAQUE_RIM = 1.5

    type PlaneArt = {
        clip: string
        transform: string
        frame: RectangleDimensions
        image: BoundingBox
    }

    function planeArt(shown: Plane): PlaneArt {
        const { plaque } = shown
        const across = plaque.width - PLAQUE_RIM * 2
        const down = plaque.height - PLAQUE_RIM * 2
        const frame = shown.sideways
            ? { width: down, height: across }
            : { width: across, height: down }
        const middle = { x: plaque.x + plaque.width / 2, y: plaque.y + plaque.height / 2 }
        return {
            clip: `${boardId}-plane-${shown.tile}${shown.ghost ? '-ghost' : ''}`,
            transform: shown.sideways
                ? `translate(${middle.x} ${middle.y}) rotate(-90) translate(${-frame.width / 2} ${-frame.height / 2})`
                : `translate(${plaque.x + PLAQUE_RIM} ${plaque.y + PLAQUE_RIM})`,
            frame,
            image: coverFromTop(frame, printedTileSize(campaignTile(shown.tile)))
        }
    }

    const planes: Plane[] = $derived(
        gameState.campaigns.flatMap((campaign) =>
            campaign.flight
                ? [
                      planeOf(
                          campaign.tile,
                          campaign.flight,
                          campaign.good,
                          placedBy(campaign).placedBy,
                          campaign.turns,
                          false
                      )
                  ]
                : []
        )
    )

    const ghost = $derived(session.ghost)
    const ghostPlane = $derived(
        ghost?.kind === 'airplane'
            ? planeOf(
                  ghost.tile,
                  ghost.flight,
                  ghost.good,
                  session.chain(session.myPlayerId).fill,
                  session.willBeEternal ? undefined : session.campaignLength,
                  true
              )
            : undefined
    )
    const reached = $derived(new Set(session.ghostReach))

    const pressable: Point[] = $derived.by(() => {
        const seen = new Map<string, Point>()
        for (const spot of session.spots) {
            for (const cell of spot.cells) seen.set(cellKey(cell), cell)
        }
        return [...seen.values()]
    })

    function edgeBox(target: EdgeTarget): BoundingBox {
        const along = target.index * SQUARE
        const outside = target.fromEnd ? (target.axis === Axis.Row ? mapWidth : mapHeight) : -MARGIN
        return target.axis === Axis.Row
            ? { x: outside, y: along, width: MARGIN, height: SQUARE }
            : { x: along, y: outside, width: SQUARE, height: MARGIN }
    }

    const route = $derived.by(() => {
        const option = session.drinkOption
        if (!option) return undefined
        const [first] = option.road ?? []
        const door = option.from && first ? between(center(option.from), center(first)) : undefined
        const stops = [...(door ? [door] : []), ...(option.road ?? []).map(center)]
        return {
            door,
            path:
                stops.length > 0
                    ? stops
                          .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`)
                          .join('')
                    : undefined,
            tiles: (option.flight ?? []).map((tile) => ({
                x: tile.x * TILE,
                y: tile.y * TILE
            })),
            sources: new Set(option.sources.map((source) => cellKey(source.cell)))
        }
    })

    const sourceTargets = $derived(session.sourceTargets)
    // Keeps its width on screen: on a phone the whole map is drawn small, and a ring that shrank
    // with it could not be found.
    const ringWidth = $derived(4 * Math.max(1, Math.min(2.6, 1 / viewScale)))
    const reachable = $derived(new Set(sourceTargets.map((source) => cellKey(source.cell))))

    // A bead sits on every tile border a drive crosses, which is what its distance counts.
    const delivery = $derived.by(() => {
        const sale = session.delivery
        const home = houses.find((house) => house.house === sale?.house)
        if (!sale || !home) return undefined
        const beads = new Map<string, Point>()
        const drives = sale.offers.map((offer) => {
            const cells = [offer.route.from, ...offer.route.road, offer.route.to]
            const steps = cells.slice(1).map((cell, index) => ({
                border: between(center(cells[index]), center(cell)),
                crossed: session.board.crossing(cells[index], cell) > 0
            }))
            for (const step of steps) {
                if (step.crossed) beads.set(`${step.border.x},${step.border.y}`, step.border)
            }
            const door = steps[0].border
            const curb = steps[steps.length - 1].border
            const stops = [door, ...offer.route.road.map(center), curb]
            return {
                playerId: offer.playerId,
                color: session.chain(offer.playerId).fill,
                served: offer.playerId === sale.playerId,
                path: stops
                    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`)
                    .join(''),
                door,
                curb
            }
        })
        const zoom = Math.max(0.6, Math.min(3, 1 / viewScale))
        const map = { x: 0, y: 0, width: mapWidth, height: mapHeight }
        const stands = sale.offers.map((offer) =>
            restaurants.find((restaurant) =>
                restaurantCells(restaurant.cell).some((cell) => sameCell(cell, offer.route.from))
            )
        )
        const lot = home.garden ? boxOf([...home.cells, ...home.gardenCells]) : home.box
        const taken = [
            lot,
            ...stands.flatMap((stand) => (stand ? [stand.box] : [])),
            ...sale.offers.flatMap((offer) => offer.route.road.map((cell) => boxOf([cell])))
        ]
        const sold = sale.playerId !== undefined
        const wanted: { good: Good; count: number; x: number; width: number; end: number }[] = []
        for (const { good, count } of wantedGoods(sale.demand)) {
            const start = wanted.at(-1)?.end ?? 7
            const x = start + (count > 1 ? BILL.count : 0)
            const width = BILL.good * GOOD_ASPECT[good]
            wanted.push({ good, count, x, width, end: x + width + 5 })
        }
        const earned = sold ? `+${money(sale.income)}` : 'NO SALE'
        const earnedAt = wanted.at(-1)?.end ?? 7
        const gardenAt = earnedAt + earned.length * 7 + 4
        const billWidth = sold
            ? gardenAt + (sale.garden ? 44 : 3)
            : earnedAt + earned.length * 5.6 + 7
        const bill = placeTag(
            lot,
            { width: billWidth * zoom, height: BILL.height * zoom },
            taken,
            map
        )
        taken.push(bill)
        const tie = tieNote(sale.offers)
        const quotes = sale.offers.flatMap((offer, index) => {
            const stand = stands[index]
            if (!stand) return []
            const served = offer.playerId === sale.playerId
            const note = served ? tie : undefined
            const size = note === undefined ? QUOTE.plain : QUOTE.tied
            const box = placeTag(
                stand.box,
                { width: size.width * zoom, height: size.height * zoom },
                taken,
                map
            )
            taken.push(box)
            return [{ offer, box, size, note, served }]
        })
        return {
            box: home.box,
            garden: home.garden,
            served: drives.filter((drive) => drive.served),
            passed: drives.filter((drive) => !drive.served),
            drives,
            beads: [...beads.values()],
            bead: Math.min(7, Math.max(3.4, 4 * zoom)),
            zoom,
            bill: {
                box: bill,
                width: billWidth,
                wanted,
                earned,
                earnedAt,
                sold,
                gardenAt: sold && sale.garden ? gardenAt : undefined
            },
            quotes
        }
    })

    // In the units they keep on screen.
    const QUOTE = { plain: { width: 70, height: 20 }, tied: { width: 86, height: 31 } }
    const BILL = { height: 20, good: 12, count: 13 }

    const movable = $derived(
        restaurants.filter((restaurant) => session.movable.includes(restaurant.id))
    )

    function pressKey(event: KeyboardEvent, press: () => void) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        press()
    }

    function gardenTurn(box: BoundingBox): string {
        return box.height > box.width
            ? `translate(${box.x + box.width} ${box.y}) rotate(90)`
            : `translate(${box.x} ${box.y})`
    }

    const PLAQUE = MARGIN - 2

    function stickerSize(good: Good): RectangleDimensions {
        const aspect = GOOD_STICKER_ASPECT[good]
        const height = Math.min(2 * DEMAND_RADIUS, (2 * DEMAND_RADIUS) / aspect)
        return { width: aspect * height, height }
    }

    type CampaignMark = { sticker: BoundingBox; at: Point; size: number }

    // Drawn as one line so that its two loops stay open under an edge.
    const FOREVER =
        'M0 0C3 -5.4 10 -5.4 10 0C10 5.4 3 5.4 0 0C-3 -5.4 -10 -5.4 -10 0C-10 5.4 -3 5.4 0 0Z'

    // Keeps clear of the number printed at the top right of the art, which a quarter turn takes
    // to the bottom.
    function campaignMark(good: Good, box: BoundingBox, turned: boolean): CampaignMark {
        const roomy = box.width > SQUARE || box.height > SQUARE
        const inset = 1.5
        const full = stickerSize(good)
        const fit = roomy ? 1 : Math.min(32 / full.width, 37 / full.height)
        const width = full.width * fit
        const height = full.height * fit
        const band = roomy ? 2 * DEMAND_RADIUS : height
        const top = turned ? box.y + inset : box.y + box.height - inset - band
        const sticker = { x: box.x + inset, y: top + (band - height) / 2, width, height }
        return {
            sticker,
            at: { x: sticker.x + width / 2, y: sticker.y + height / 2 },
            size: roomy ? 24 : 20
        }
    }

    function tileTurn(box: BoundingBox, turned: boolean): string {
        return turned
            ? `translate(${box.x + box.width} ${box.y}) rotate(90)`
            : `translate(${box.x} ${box.y})`
    }

    const tiles = $derived(
        gameState.tiles.map((tile) => ({ x: tile.column * TILE, y: tile.row * TILE }))
    )

    const ghostHouse = $derived.by(() => {
        if (ghost?.kind !== 'house') return undefined
        return {
            house: ghost.house,
            box: boxOf(rectCells(ghost.cell, HOUSE_SIZE, HOUSE_SIZE)),
            garden: boxOf(gardenCells(ghost.cell, ghost.garden)),
            upright: ghost.garden === Side.East || ghost.garden === Side.West
        }
    })

    const ghostGarden = $derived(ghost?.kind === 'garden' ? boxOf(ghost.cells) : undefined)

    const ghostCampaign = $derived.by(() => {
        if (ghost?.kind !== 'campaign') return undefined
        const tile = campaignTile(ghost.tile)
        const { width, height } = campaignFootprint(tile, ghost.turned)
        return {
            tile: ghost.tile,
            good: ghost.good,
            turned: ghost.turned,
            box: boxOf(rectCells(ghost.cell, width, height)),
            width: tile.width,
            height: tile.height,
            ...reachOf(tile.kind, rectCells(ghost.cell, width, height))
        }
    })

    function reachOf(
        kind: CampaignKind,
        cells: Point[]
    ): { reach?: { area: string; edge: string } } {
        if (kind === CampaignKind.Radio) {
            const [cell] = cells
            const left = Math.max(0, (Math.floor(cell.x / TILE_SIZE) - 1) * TILE)
            const top = Math.max(0, (Math.floor(cell.y / TILE_SIZE) - 1) * TILE)
            const right = Math.min(mapWidth, (Math.floor(cell.x / TILE_SIZE) + 2) * TILE)
            const bottom = Math.min(mapHeight, (Math.floor(cell.y / TILE_SIZE) + 2) * TILE)
            const area = `M${left} ${top}H${right}V${bottom}H${left}Z`
            return { reach: { area, edge: area } }
        }
        if (kind !== CampaignKind.Mailbox) return {}
        const block = board.block(cells)
        const inside = (x: number, y: number) => block.has(cellKey({ x, y }))
        let area = ''
        let edge = ''
        for (const key of block) {
            const [x, y] = key.split(',').map(Number)
            const at = corner({ x, y })
            area += `M${at.x} ${at.y}h${SQUARE}v${SQUARE}h${-SQUARE}Z`
            if (!inside(x, y - 1)) edge += `M${at.x} ${at.y}h${SQUARE}`
            if (!inside(x, y + 1)) edge += `M${at.x} ${at.y + SQUARE}h${SQUARE}`
            if (!inside(x - 1, y)) edge += `M${at.x} ${at.y}v${SQUARE}`
            if (!inside(x + 1, y)) edge += `M${at.x + SQUARE} ${at.y}v${SQUARE}`
        }
        return { reach: { area, edge } }
    }
</script>

{#snippet number(value: number | string, x: number, y: number, radius: number)}
    <circle cx={x} cy={y} r={radius} class="number-disc"></circle>
    <text {x} y={y + radius * 1.25 * CAPS_SHIFT} class="number" font-size={radius * 1.25}
        >{value}</text
    >
{/snippet}

{#snippet campaignTag(good: Good, turns: number | undefined, mark: CampaignMark)}
    <image
        href={GOOD_STICKER_ART[good]}
        x={mark.sticker.x}
        y={mark.sticker.y}
        width={mark.sticker.width}
        height={mark.sticker.height}
        preserveAspectRatio="none"
    ></image>
    {#if turns === undefined}
        <g transform="translate({mark.at.x} {mark.at.y}) scale({mark.size / 24})">
            <path d={FOREVER} class="forever-edge"></path>
            <path d={FOREVER} class="forever"></path>
        </g>
    {:else}
        <text
            x={mark.at.x}
            y={mark.at.y + mark.size * CAPS_SHIFT}
            class="runs"
            font-size={mark.size}>{turns}</text
        >
    {/if}
{/snippet}

{#snippet doorMark(turn: number)}
    <path d="M 53 9 H 71 V 27" class="door" transform="rotate({turn} {SQUARE} {SQUARE})"></path>
{/snippet}

{#snippet soonBand()}
    <g transform="rotate(-12 {SQUARE} {SQUARE})">
        <rect x="-2" y={SQUARE - 10} width={SQUARE * 2 + 4} height="20" class="soon"></rect>
        <text x={SQUARE} y={SQUARE + 12 * CAPS_SHIFT} class="soon-text" font-size="12"
            >Coming soon</text
        >
    </g>
{/snippet}

{#snippet plane(shown: Plane)}
    <g class="plane" class:ghost={shown.ghost}>
        {#if shown.placedBy !== undefined}
            <rect
                x={shown.band.x}
                y={shown.band.y}
                width={shown.band.width}
                height={shown.band.height}
                class="band-casing"
            ></rect>
        {/if}
        <rect
            x={shown.band.x}
            y={shown.band.y}
            width={shown.band.width}
            height={shown.band.height}
            class="band"
            class:placed={shown.placedBy !== undefined}
            style:--placed-by={shown.placedBy}
        ></rect>
        <rect
            x={shown.plaque.x}
            y={shown.plaque.y}
            width={shown.plaque.width}
            height={shown.plaque.height}
            rx="3"
            class="plaque"
            class:placed={shown.placedBy !== undefined}
            style:--placed-by={shown.placedBy}
        ></rect>
        {#if shown.plaque.width === shown.plaque.height}
            <image
                href={CAMPAIGN_ART[shown.tile]}
                x={shown.plaque.x + 1.5}
                y={shown.plaque.y + 1.5}
                width={PLAQUE - 3}
                height={PLAQUE / 2 - 2}
                preserveAspectRatio="xMaxYMin meet"
            ></image>
        {:else}
            {@const art = planeArt(shown)}
            <clipPath id={art.clip}>
                <rect width={art.frame.width} height={art.frame.height}></rect>
            </clipPath>
            <g transform={art.transform} clip-path="url(#{art.clip})">
                <image
                    href={CAMPAIGN_ART[shown.tile]}
                    x={art.image.x}
                    y={art.image.y}
                    width={art.image.width}
                    height={art.image.height}
                    preserveAspectRatio="none"
                ></image>
            </g>
        {/if}
        {@render campaignTag(shown.good, shown.turns, campaignMark(shown.good, shown.tag, false))}
    </g>
{/snippet}

<svg
    class="board"
    data-testid="fcm-board"
    viewBox="{-MARGIN} {-MARGIN} {size.width} {size.height}"
    width={size.width}
    height={size.height}
    role="img"
    aria-label="The town"
>
    <rect x="-6" y="-6" width={mapWidth + 12} height={mapHeight + 12} rx="4" class="map-edge"
    ></rect>
    <rect width={mapWidth} height={mapHeight} class="paper"></rect>

    {#each ground.lots as cell (cellKey(cell))}
        <rect
            x={cell.x * SQUARE + 0.5}
            y={cell.y * SQUARE + 0.5}
            width={SQUARE - 1}
            height={SQUARE - 1}
            class="lot"
        ></rect>
    {/each}
    {#each ground.roads as cell (cellKey(cell))}
        <rect x={cell.x * SQUARE} y={cell.y * SQUARE} width={SQUARE} height={SQUARE} class="road"
        ></rect>
    {/each}
    <path d={ground.lines.join('')} class="lane"></path>
    {#each ground.bridges as bridge (cellKey(bridge.cell))}
        {@const at = corner(bridge.cell)}
        {@const row = bridge.axis === Axis.Row}
        <g
            transform="translate({at.x} {at.y}){row
                ? ''
                : ` rotate(90 ${SQUARE / 2} ${SQUARE / 2})`}"
        >
            <rect x="-3" y="2" width={SQUARE + 6} height={SQUARE - 4} class="deck"></rect>
            <path
                d="M-9 -4L-3 2H{SQUARE + 3}L{SQUARE + 9} -4M-9 {SQUARE + 4}L-3 {SQUARE -
                    2}H{SQUARE + 3}L{SQUARE + 9} {SQUARE + 4}"
                class="rail"
            ></path>
            <path d="M-3 {SQUARE / 2}H{SQUARE + 3}" class="lane over"></path>
        </g>
    {/each}
    {#each tiles as tile (`${tile.x}/${tile.y}`)}
        <rect x={tile.x} y={tile.y} width={TILE} height={TILE} class="tile-edge"></rect>
    {/each}

    {#each ground.drinks as drink (cellKey(drink.cell))}
        {@const at = corner(drink.cell)}
        {@const art = DRINK_SOURCE_ART[drink.good]}
        <rect x={at.x} y={at.y} width={SQUARE} height={SQUARE} fill={GOOD_COLORS[drink.good]}
        ></rect>
        {#if art}
            <image href={art} x={at.x} y={at.y} width={SQUARE} height={SQUARE}></image>
        {/if}
        <rect x={at.x} y={at.y} width={SQUARE} height={SQUARE} class="source"></rect>
    {/each}

    {#each houses as house (house.house)}
        {#if house.garden}
            <g transform={gardenTurn(house.garden)}>
                <image
                    href={GARDEN_ART}
                    width={SQUARE * 2}
                    height={SQUARE}
                    preserveAspectRatio="none"
                ></image>
            </g>
            <rect
                x={house.garden.x}
                y={house.garden.y}
                width={house.garden.width}
                height={house.garden.height}
                class="piece-edge"
            ></rect>
        {/if}
        <image
            href={HOUSE_ART}
            x={house.box.x}
            y={house.box.y}
            width={house.box.width}
            height={house.box.height}
            preserveAspectRatio="none"
        ></image>
        <rect
            x={house.box.x}
            y={house.box.y}
            width={house.box.width}
            height={house.box.height}
            class="piece-edge"
            class:reached={reached.has(house.house)}
        ></rect>
        {@render number(house.house, house.box.x + house.box.width - 15, house.box.y + 15, 13)}
        {#each house.demand as good, index (index)}
            {@const spot = house.spots[index]}
            {#if spot}
                {@const size = stickerSize(good)}
                <image
                    href={GOOD_STICKER_ART[good]}
                    x={spot.x - size.width / 2}
                    y={spot.y - size.height / 2}
                    width={size.width}
                    height={size.height}
                    preserveAspectRatio="none"
                ></image>
            {/if}
        {/each}
    {/each}

    {#each groundCampaigns as shown (shown.campaign.tile)}
        <g transform={tileTurn(shown.box, shown.turned)}>
            <image
                href={CAMPAIGN_ART[shown.campaign.tile]}
                width={shown.width * SQUARE}
                height={shown.height * SQUARE}
                preserveAspectRatio="none"
            ></image>
        </g>
        {#if shown.placedBy}
            <rect
                x={shown.box.x + 1.5}
                y={shown.box.y + 1.5}
                width={shown.box.width - 3}
                height={shown.box.height - 3}
                fill="none"
                stroke={shown.placedBy}
                stroke-width="3"
            ></rect>
        {/if}
        <rect
            x={shown.box.x}
            y={shown.box.y}
            width={shown.box.width}
            height={shown.box.height}
            class="piece-edge"
        ></rect>
        {@render campaignTag(
            shown.campaign.good,
            shown.campaign.turns,
            campaignMark(shown.campaign.good, shown.box, shown.turned)
        )}
    {/each}

    {#each planes as shown (shown.tile)}
        {@render plane(shown)}
    {/each}

    {#each restaurants as restaurant (restaurant.id)}
        <g transform="translate({restaurant.box.x} {restaurant.box.y})">
            <rect width={SQUARE * 2} height={SQUARE * 2} rx="5" class="plot"></rect>
            <image
                href={restaurant.chain.art.logo}
                x={LOGO_INSET}
                y={LOGO_INSET}
                width={SQUARE * 2 - LOGO_INSET * 2}
                height={SQUARE * 2 - LOGO_INSET * 2}
            ></image>
            <rect
                x="2"
                y="2"
                width={SQUARE * 2 - 4}
                height={SQUARE * 2 - 4}
                rx="4"
                fill="none"
                stroke={restaurant.chain.fill}
                stroke-width="4"
            ></rect>
            <rect width={SQUARE * 2} height={SQUARE * 2} rx="5" class="piece-edge"></rect>
            {@render doorMark(restaurant.turn)}
            {#each restaurant.driveIn as turn (turn)}
                {@render doorMark(turn)}
            {/each}
            {#if !restaurant.open}
                {@render soonBand()}
            {/if}
        </g>
    {/each}

    {#if delivery}
        <rect
            x={delivery.box.x}
            y={delivery.box.y}
            width={delivery.box.width}
            height={delivery.box.height}
            class="delivered"
        ></rect>
        {#if delivery.garden}
            <rect
                x={delivery.garden.x}
                y={delivery.garden.y}
                width={delivery.garden.width}
                height={delivery.garden.height}
                class="delivered"
            ></rect>
        {/if}
        <g class="drives">
            {#each delivery.passed as drive (drive.playerId)}
                <path d={drive.path} class="drive-casing"></path>
            {/each}
            {#each delivery.passed as drive (drive.playerId)}
                <path d={drive.path} class="drive-line" stroke={drive.color}></path>
            {/each}
            {#each delivery.served as drive (drive.playerId)}
                <path d={drive.path} class="drive-casing served"></path>
                <path d={drive.path} class="drive-line served" stroke={drive.color}></path>
            {/each}
            {#each delivery.beads as bead (`${bead.x},${bead.y}`)}
                <circle cx={bead.x} cy={bead.y} r={delivery.bead} class="drive-bead"></circle>
            {/each}
            {#each delivery.drives as drive (drive.playerId)}
                <circle
                    cx={drive.door.x}
                    cy={drive.door.y}
                    r={drive.served ? 6 : 4.5}
                    class="drive-end"
                    fill={drive.color}
                ></circle>
                {#if drive.served}
                    <circle
                        cx={drive.curb.x}
                        cy={drive.curb.y}
                        r="6"
                        class="drive-end"
                        fill={drive.color}
                    ></circle>
                {/if}
            {/each}
        </g>
        <g class="delivery-tags">
            <g
                transform="translate({delivery.bill.box.x} {delivery.bill.box
                    .y}) scale({delivery.zoom})"
            >
                <rect
                    width={delivery.bill.width}
                    height={BILL.height}
                    rx={BILL.height / 2}
                    class="bill"
                    class:unsold={!delivery.bill.sold}
                ></rect>
                {#each delivery.bill.wanted as want (want.good)}
                    {#if want.count > 1}
                        <text
                            x={want.x - 1.5}
                            y={BILL.height / 2 + 12 * CAPS_SHIFT}
                            class="bill-text count"
                            font-size="12">{want.count}×</text
                        >
                    {/if}
                    <image
                        href={GOOD_ART[want.good]}
                        x={want.x}
                        y={(BILL.height - BILL.good) / 2}
                        width={want.width}
                        height={BILL.good}
                        preserveAspectRatio="xMidYMid meet"
                    ></image>
                {/each}
                <text
                    x={delivery.bill.earnedAt}
                    y={BILL.height / 2 + (delivery.bill.sold ? 13 : 10) * CAPS_SHIFT}
                    class="bill-text"
                    font-size={delivery.bill.sold ? 13 : 10}>{delivery.bill.earned}</text
                >
                {#if delivery.bill.gardenAt !== undefined}
                    <text
                        x={delivery.bill.gardenAt}
                        y={BILL.height / 2 + 7.5 * CAPS_SHIFT}
                        class="bill-text small"
                        font-size="7.5">GARDEN ×2</text
                    >
                {/if}
            </g>
            {#each delivery.quotes as quote (quote.offer.playerId)}
                {@const shift = (quote.size.width - QUOTE.plain.width) / 2}
                <g
                    transform="translate({quote.box.x} {quote.box.y}) scale({delivery.zoom})"
                    class="quote"
                    class:served={quote.served}
                >
                    <rect
                        width={quote.size.width}
                        height={quote.size.height}
                        rx="10"
                        class="quote-card"
                    ></rect>
                    <g transform="translate({shift} 0)">
                        <text x="15" y={10 + 13 * CAPS_SHIFT} class="tag-text" font-size="13"
                            >{money(quote.offer.price)}</text
                        >
                        <text x="28.5" y={10 + 11 * CAPS_SHIFT} class="tag-text" font-size="11"
                            >+</text
                        >
                        <text x="37.5" y={10 + 13 * CAPS_SHIFT} class="tag-text" font-size="13"
                            >{quote.offer.distance}</text
                        >
                        <text x="46.5" y={10 + 11 * CAPS_SHIFT} class="tag-text" font-size="11"
                            >=</text
                        >
                        <text x="58" y={10 + 13 * CAPS_SHIFT} class="tag-text" font-size="13"
                            >{quote.offer.price + quote.offer.distance}</text
                        >
                    </g>
                    {#if quote.note}
                        <text
                            x={quote.size.width / 2}
                            y={24.5 + 7.5 * CAPS_SHIFT}
                            class="quote-label"
                            font-size="7.5">TIE · {quote.note.toUpperCase()}</text
                        >
                    {/if}
                </g>
            {/each}
        </g>
    {/if}

    {#if route}
        {#each route.tiles as tile (`${tile.x}/${tile.y}`)}
            <rect x={tile.x + 3} y={tile.y + 3} width={TILE - 6} height={TILE - 6} class="flown"
            ></rect>
        {/each}
        {#if route.path}
            <path d={route.path} class="route casing"></path>
            <path d={route.path} class="route"></path>
        {/if}
        {#if route.door}
            <circle cx={route.door.x} cy={route.door.y} r="8" class="route-door"></circle>
        {/if}
    {/if}

    {#if sourceTargets.length > 0}
        {#each ground.drinks as drink (cellKey(drink.cell))}
            {#if !reachable.has(cellKey(drink.cell))}
                {@const at = corner(drink.cell)}
                <rect x={at.x} y={at.y} width={SQUARE} height={SQUARE} class="source-far"></rect>
            {/if}
        {/each}
    {/if}
    {#each sourceTargets as source (cellKey(source.cell))}
        {@const at = corner(source.cell)}
        {@const taken = route?.sources.has(cellKey(source.cell)) ?? false}
        {@const out = ringWidth / 2}
        <rect
            x={at.x - out}
            y={at.y - out}
            width={SQUARE + 2 * out}
            height={SQUARE + 2 * out}
            rx="3"
            class="source-ring casing"
            stroke-width={ringWidth + 3}
        ></rect>
        <rect
            x={at.x - out}
            y={at.y - out}
            width={SQUARE + 2 * out}
            height={SQUARE + 2 * out}
            rx="3"
            class="source-ring"
            class:taken
            stroke-width={ringWidth}
        ></rect>
        {#if taken}
            <g transform="translate({at.x + SQUARE} {at.y}) scale({ringWidth / 4})">
                <circle r="7.5" class="taken-disc"></circle>
                <path d="M-3.4 0.2 -1 2.7 3.6 -2.6" class="taken-tick"></path>
            </g>
        {/if}
        <rect
            x={at.x - ringWidth}
            y={at.y - ringWidth}
            width={SQUARE + 2 * ringWidth}
            height={SQUARE + 2 * ringWidth}
            class="source-target"
            role="button"
            tabindex="-1"
            aria-label="Collect {source.good} here"
            aria-pressed={taken}
            onclick={() => session.pressSource(source.cell)}
            onkeydown={(event) => pressKey(event, () => session.pressSource(source.cell))}
        ></rect>
    {/each}

    {#if session.spot && !ghostHouse && !ghostGarden && !ghostCampaign && ghost?.kind !== 'restaurant'}
        {#each session.spot.cells as cell (cellKey(cell))}
            <rect
                x={cell.x * SQUARE + 2}
                y={cell.y * SQUARE + 2}
                width={SQUARE - 4}
                height={SQUARE - 4}
                class="ghost-cell"
            ></rect>
        {/each}
    {/if}

    {#if ghostHouse}
        <g class="ghost-piece">
            <g transform={gardenTurn(ghostHouse.garden)}>
                <image
                    href={GARDEN_ART}
                    width={SQUARE * 2}
                    height={SQUARE}
                    preserveAspectRatio="none"
                ></image>
            </g>
            <image
                href={HOUSE_ART}
                x={ghostHouse.box.x}
                y={ghostHouse.box.y}
                width={ghostHouse.box.width}
                height={ghostHouse.box.height}
                preserveAspectRatio="none"
            ></image>
        </g>
        <rect
            x={Math.min(ghostHouse.box.x, ghostHouse.garden.x)}
            y={Math.min(ghostHouse.box.y, ghostHouse.garden.y)}
            width={ghostHouse.upright ? SQUARE * 3 : SQUARE * 2}
            height={ghostHouse.upright ? SQUARE * 2 : SQUARE * 3}
            class="ghost-edge"
        ></rect>
        {@render number(
            ghostHouse.house,
            ghostHouse.box.x + ghostHouse.box.width - 15,
            ghostHouse.box.y + 15,
            13
        )}
    {/if}

    {#if ghostGarden}
        <g class="ghost-piece" transform={gardenTurn(ghostGarden)}>
            <image href={GARDEN_ART} width={SQUARE * 2} height={SQUARE} preserveAspectRatio="none"
            ></image>
        </g>
        <rect
            x={ghostGarden.x}
            y={ghostGarden.y}
            width={ghostGarden.width}
            height={ghostGarden.height}
            class="ghost-edge"
        ></rect>
    {/if}
    {#if ghostCampaign}
        {#if ghostCampaign.reach}
            <g class="reach" style:--placed-by={session.chain(session.myPlayerId).fill}>
                <path d={ghostCampaign.reach.area} class="reach-wash"></path>
                <path d={ghostCampaign.reach.edge} class="band-casing"></path>
                <path d={ghostCampaign.reach.edge} class="reach-line"></path>
            </g>
        {/if}
        <g class="ghost-piece" transform={tileTurn(ghostCampaign.box, ghostCampaign.turned)}>
            <image
                href={CAMPAIGN_ART[ghostCampaign.tile]}
                width={ghostCampaign.width * SQUARE}
                height={ghostCampaign.height * SQUARE}
                preserveAspectRatio="none"
            ></image>
        </g>
        <rect
            x={ghostCampaign.box.x}
            y={ghostCampaign.box.y}
            width={ghostCampaign.box.width}
            height={ghostCampaign.box.height}
            class="ghost-edge"
        ></rect>
        {@const turns = session.willBeEternal ? undefined : session.campaignLength}
        {@render campaignTag(
            ghostCampaign.good,
            turns,
            campaignMark(ghostCampaign.good, ghostCampaign.box, ghostCampaign.turned)
        )}
    {/if}

    {#if ghost?.kind === 'restaurant'}
        {@const box = boxOf(restaurantCells(ghost.cell))}
        <g transform="translate({box.x} {box.y})">
            <rect width={SQUARE * 2} height={SQUARE * 2} rx="5" class="plot"></rect>
            <image
                class="ghost-piece"
                href={ghost.chain.art.logo}
                x={LOGO_INSET}
                y={LOGO_INSET}
                width={SQUARE * 2 - LOGO_INSET * 2}
                height={SQUARE * 2 - LOGO_INSET * 2}
            ></image>
            <rect width={SQUARE * 2} height={SQUARE * 2} rx="5" class="ghost-edge"></rect>
            {@render doorMark(degreesFromTopRight(ghost.cell, ghost.entrance))}
            {#if ghost.soon}
                {@render soonBand()}
            {/if}
        </g>
    {/if}

    {#each session.anchors as cell (cellKey(cell))}
        {@const at = center(cell)}
        {#if session.turnable.has(cellKey(cell))}
            <g transform="translate({at.x} {at.y})">
                <circle r="9.5" class="anchor"></circle>
                <path d="M3.9 1.4A4.2 4.2 0 1 1 1.4 -3.9" class="turn-arc"></path>
                <path d="M4.4 -2.9L1.9 -6.6L0.5 -1.6Z" class="turn-head"></path>
            </g>
        {:else}
            <circle cx={at.x} cy={at.y} r="7" class="anchor"></circle>
        {/if}
    {/each}

    {#each movable as restaurant (restaurant.id)}
        <rect
            x={restaurant.box.x + 2}
            y={restaurant.box.y + 2}
            width={SQUARE * 2 - 4}
            height={SQUARE * 2 - 4}
            rx="4"
            class="movable"
            class:moving={restaurant.id === session.movingRestaurant?.id}
            role="button"
            tabindex="-1"
            aria-label="Move this restaurant"
            onclick={() => session.chooseMove(restaurant.id)}
            onkeydown={(event) => pressKey(event, () => session.chooseMove(restaurant.id))}
        ></rect>
    {/each}

    {#each pressable as cell (cellKey(cell))}
        <rect
            x={cell.x * SQUARE}
            y={cell.y * SQUARE}
            width={SQUARE}
            height={SQUARE}
            class="press"
            role="button"
            tabindex="-1"
            aria-label="Square {cell.x + 1}, {cell.y + 1}"
            onclick={() => session.pressCell(cell)}
            onkeydown={(event) => pressKey(event, () => session.pressCell(cell))}
        ></rect>
    {/each}

    {#each session.edgeTargets as target (`${target.axis}/${target.index}/${target.fromEnd}`)}
        {@const box = edgeBox(target)}
        <rect
            x={box.x + 3}
            y={box.y + 3}
            width={box.width - 6}
            height={box.height - 6}
            rx="4"
            class="edge"
            role="button"
            tabindex="-1"
            aria-label="Fly along {target.axis} {target.index + 1}"
            onclick={() => session.pressEdge(target)}
            onkeydown={(event) => pressKey(event, () => session.pressEdge(target))}
        ></rect>
    {/each}

    <!-- Over the marks along the edge, which still take a press through it. -->
    {#if ghostPlane}
        {@render plane(ghostPlane)}
    {/if}
</svg>

<style>
    .board {
        display: block;
        font-family: var(--fc-caps);
        user-select: none;
        -webkit-user-select: none;
    }
    .map-edge {
        fill: var(--fc-ink);
    }
    .paper {
        fill: #f7edd6;
    }
    .lot {
        fill: #f7edd6;
        stroke: #d9ccae;
        stroke-width: 1;
    }
    .road {
        fill: #858a8c;
        /* Closes the hairline a scaled board leaves between neighboring road squares. */
        stroke: #858a8c;
        stroke-width: 0.6;
    }
    .deck {
        fill: #9da2a3;
    }
    .rail {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 2.4;
    }
    .lane {
        fill: none;
        stroke: #f7edd6;
        stroke-width: 1.8;
        /* Ten to a period, so every half square holds two dashes and starts and ends mid-gap:
           the runs between square centers then meet without a long or doubled dash. */
        stroke-dasharray: 6 4;
        stroke-dashoffset: 8;
    }
    .lane.over {
        stroke-dashoffset: 5;
    }
    .tile-edge {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.6;
    }
    .source {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.4;
    }
    .band {
        fill: var(--fc-ink);
        fill-opacity: 0.06;
        stroke: var(--fc-ink);
        stroke-width: 1.5;
    }
    .band.placed {
        fill: var(--placed-by);
        fill-opacity: 0.14;
        stroke: var(--placed-by);
        stroke-width: 2;
    }
    .band-casing {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 4;
        stroke-linecap: square;
    }
    .reach-wash {
        fill: var(--placed-by);
        fill-opacity: 0.26;
    }
    .reach-line {
        fill: none;
        stroke: var(--placed-by);
        stroke-width: 2;
        stroke-linecap: square;
    }
    .ghost .band.placed {
        fill-opacity: 0.26;
    }
    .piece-edge {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.6;
    }
    .piece-edge.reached {
        stroke: var(--fc-mustard);
        stroke-width: 5;
    }
    .number-disc {
        fill: var(--fc-ink);
        stroke: #f7edd6;
        stroke-width: 1.2;
    }
    .number {
        fill: #f7edd6;
        font-weight: 700;
        text-anchor: middle;
    }
    .tag-text {
        fill: var(--fc-ink);
        font-weight: 700;
        text-anchor: middle;
    }
    .forever-edge {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 6.4;
        stroke-linejoin: round;
    }
    .forever {
        fill: none;
        stroke: #fdf6e3;
        stroke-width: 3;
        stroke-linejoin: round;
    }
    .runs {
        fill: #fdf6e3;
        stroke: var(--fc-ink);
        stroke-width: 3.6;
        stroke-linejoin: round;
        paint-order: stroke;
        font-weight: 700;
        text-anchor: middle;
    }
    .plaque {
        fill: #94a89d;
        stroke: var(--fc-ink);
        stroke-width: 1.6;
    }
    .plaque.placed {
        stroke: var(--placed-by);
        stroke-width: 3;
    }
    .plot {
        fill: #f7edd6;
    }
    .soon {
        fill: var(--fc-ink);
    }
    .soon-text {
        fill: var(--fc-mustard);
        font-weight: 700;
        letter-spacing: 0.06em;
        text-anchor: middle;
        text-transform: uppercase;
    }
    .door {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 3.5;
        stroke-linecap: square;
        stroke-linejoin: miter;
        pointer-events: none;
    }
    .drives {
        pointer-events: none;
    }
    .drive-casing {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 6.5;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .drive-casing.served {
        stroke-width: 11.5;
    }
    .drive-line {
        fill: none;
        stroke-width: 3.5;
        stroke-linejoin: round;
        stroke-dasharray: 6 5;
    }
    .drive-line.served {
        stroke-width: 8;
        stroke-linecap: round;
        stroke-dasharray: none;
    }
    .drive-bead {
        fill: #fdf6e3;
        stroke: var(--fc-ink);
        stroke-width: 1.4;
    }
    .drive-end {
        stroke: var(--fc-ink);
        stroke-width: 1.8;
    }
    .delivery-tags {
        pointer-events: none;
    }
    .bill,
    .quote-card {
        fill: #fdf6e3;
        stroke: var(--fc-ink);
        stroke-width: 1.5;
    }
    .quote.served .quote-card {
        fill: var(--fc-mustard);
    }
    .bill.unsold {
        stroke-dasharray: 4 3;
    }
    .bill-text {
        fill: var(--fc-ink);
        font-weight: 700;
    }
    .quote-label {
        fill: #4b4344;
        font-weight: 700;
        letter-spacing: 0.5px;
        text-anchor: middle;
    }
    .bill-text.count {
        text-anchor: end;
    }
    .bill-text.small {
        fill: #4b4344;
        letter-spacing: 0.5px;
    }
    .delivered {
        fill: none;
        stroke: var(--fc-mustard);
        stroke-width: 5;
        pointer-events: none;
    }
    .route {
        fill: none;
        stroke: var(--fc-mustard);
        stroke-width: 7;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
    }
    .route.casing {
        stroke: var(--fc-ink);
        stroke-width: 12;
    }
    .route-door {
        fill: var(--fc-mustard);
        stroke: var(--fc-ink);
        stroke-width: 2.5;
        pointer-events: none;
    }
    .flown {
        fill: var(--fc-mustard);
        fill-opacity: 0.2;
        stroke: var(--fc-mustard);
        stroke-width: 5;
        pointer-events: none;
    }
    .source-far {
        fill: #f7edd6;
        fill-opacity: 0.68;
        pointer-events: none;
    }
    .source-ring {
        fill: none;
        stroke: var(--fc-mint);
        pointer-events: none;
    }
    .source-ring.casing {
        stroke: var(--fc-ink);
    }
    .source-ring.taken {
        stroke: var(--fc-mustard);
    }
    .taken-disc {
        fill: var(--fc-mustard);
        stroke: var(--fc-ink);
        stroke-width: 1.5;
        pointer-events: none;
    }
    .taken-tick {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
    }
    .source-target {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }
    .ghost-cell {
        fill: var(--fc-mint);
        fill-opacity: 0.7;
        stroke: var(--fc-ink);
        stroke-width: 2;
        stroke-dasharray: 5 4;
        pointer-events: none;
    }
    .ghost-piece {
        opacity: 0.72;
        pointer-events: none;
    }
    .ghost-edge {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 2.5;
        stroke-dasharray: 6 4;
        pointer-events: none;
    }
    .anchor {
        fill: var(--fc-mint);
        stroke: var(--fc-ink);
        stroke-width: 1.6;
        pointer-events: none;
    }
    .turn-arc {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.7;
        stroke-linecap: round;
        pointer-events: none;
    }
    .turn-head {
        fill: var(--fc-ink);
        pointer-events: none;
    }
    .movable {
        fill: transparent;
        stroke: var(--fc-mint);
        stroke-width: 5;
        stroke-dasharray: 9 6;
        cursor: pointer;
        outline: none;
    }
    .movable.moving {
        stroke: var(--fc-mustard);
        stroke-dasharray: none;
    }
    .press {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }
    .edge {
        fill: var(--fc-mint);
        stroke: var(--fc-ink);
        stroke-width: 1.5;
        cursor: pointer;
        outline: none;
    }
    .plane,
    .reach {
        pointer-events: none;
    }
</style>
