<script lang="ts">
    import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
    import {
        Axis,
        CampaignKind,
        GIANT_BILLBOARDS,
        GOODS,
        GOURMET_GUIDES,
        HOUSE_SIZE,
        ParkShape,
        RURAL_AREA,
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
        houseLabel,
        liesOffTheMap,
        parkCells,
        rectCells,
        restaurantCells,
        roadArrows,
        roadCells,
        sameCell,
        type Campaign,
        type Flight,
        Good,
        type Goods,
        type LaidPark,
        type Offer,
        type ParkPlan,
        type RoadPlan,
        type Sale
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { EdgeTarget } from '$lib/model/session.svelte.js'
    import type { Chain } from '$lib/utils/chains.js'
    import {
        APARTMENT_ART,
        CAMPAIGN_ART,
        FREEWAY_ART,
        GARDEN_ART,
        DRINK_SOURCE_ART,
        GOOD_ART,
        GOOD_ASPECT,
        GOOD_STICKER_ART,
        GOOD_STICKER_ASPECT,
        HOUSE_ART,
        PARK_ART,
        PARK_TILE_ART,
        ROADWORKS_ART,
        RURAL_AREA_ART,
        WAITRESS_FACE_ART
    } from '$lib/utils/art.js'
    import {
        fillOf,
        laneStubs,
        outlineOf,
        parkArtCorners,
        type Ground
    } from '$lib/utils/mapTiles.js'
    import {
        offerMenu,
        offerSum,
        placeTag,
        straddleTag,
        quoteLine,
        saleFactor,
        servedGoods,
        tieNote,
        wantedGoods,
        type QuoteLine
    } from '$lib/utils/deliveryTags.js'
    import { money, priceText, spanText } from '$lib/utils/staff.js'
    import { driveLanes } from '$lib/utils/driveLines.js'
    import {
        CAPS_SHIFT,
        DEMAND_RADIUS,
        GOOD_COLORS,
        MARGIN,
        OUT_OF_TOWN,
        SQUARE,
        TILE,
        between,
        boxOf,
        center,
        corner,
        planeSquares,
        coverFromTop,
        demandSpots,
        gardenTurn,
        printedTileSize
    } from '$lib/utils/geometry.js'

    import HousePiece from './HousePiece.svelte'
    import MapGround from './MapGround.svelte'
    import MapTileArt from './MapTileArt.svelte'

    let { viewScale = 1 }: { viewScale?: number } = $props()

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const board = $derived(session.board)
    const frame = $derived(session.frame)
    const table = $derived(session.tableBox)
    // The squares the map spans; a tile a lobbyist added may leave corners of it empty.
    const map = $derived({
        x: board.left * SQUARE,
        y: board.top * SQUARE,
        width: (board.right - board.left) * SQUARE,
        height: (board.bottom - board.top) * SQUARE
    })
    const boardId = $props.id()

    function withinTile(along: number): number {
        return ((along % TILE_SIZE) + TILE_SIZE) % TILE_SIZE
    }

    const ground: Ground = $derived.by(() => {
        const roads: Point[] = []
        const lots: Point[] = []
        const parks: Point[] = []
        const lines: string[] = []
        const bridges: { cell: Point; axis: Axis }[] = []
        for (const cell of board.cells()) {
            const { x, y } = cell
            const square = board.square(cell)
            if (square !== Square.Road) {
                if (square === Square.Empty || square === Square.Roadworks) lots.push(cell)
                if (square === Square.Park) parks.push(cell)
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
            lines.push(...laneStubs(cell, { x: withinTile(x), y: withinTile(y) }))
        }
        return {
            roads,
            lots,
            parks,
            lines,
            bridges,
            drinks: board.drinkSources.map((source) => ({ cell: source.cell, good: source.good }))
        }
    })

    // The parks printed on the map tiles, not those a lobbyist laid.
    const printedParks: Point[] = $derived.by(() => {
        const laid = new Set(gameState.parks.flatMap((park) => parkCells(park)).map(cellKey))
        return parkArtCorners(ground.parks.filter((cell) => !laid.has(cellKey(cell))))
    })

    // A park tile as printed lies along its first row; turned over and turned, the art goes with
    // it.
    function parkTurn(park: ParkPlan): string {
        const at = center(park.cell)
        return `translate(${at.x} ${at.y}) rotate(${park.rotation * 90})${park.flipped ? ' scale(-1 1)' : ''}`
    }

    function parkArtSize(shape: ParkShape): RectangleDimensions {
        return shape === ParkShape.Strip
            ? { width: SQUARE * 4, height: SQUARE }
            : { width: SQUARE * 3, height: SQUARE * 2 }
    }

    const laidParks = $derived(
        gameState.parks.map((park: LaidPark) => ({
            park,
            key: `${cellKey(park.cell)}/${park.rotation}/${park.flipped}`,
            edge: outlineOf(parkCells(park))
        }))
    )

    type Roadwork = { key: string; area: string; edge: string; lane: string }

    // A road under construction: its squares, the lane along them and on towards the squares
    // its arrows point at.
    function roadworkOf(road: RoadPlan): Roadwork {
        const cells = roadCells({ ...road, underConstruction: true })
        const lanes: string[] = []
        cells.forEach((cell, index) => {
            const from = center(cell)
            for (const other of cells.slice(index + 1)) {
                if (Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) !== 1) continue
                const to = center(other)
                lanes.push(`M${from.x} ${from.y}L${to.x} ${to.y}`)
            }
            for (const arrow of roadArrows(road)) {
                if (Math.abs(arrow.x - cell.x) + Math.abs(arrow.y - cell.y) !== 1) continue
                lanes.push(
                    `M${from.x} ${from.y}l${((arrow.x - cell.x) * SQUARE) / 2} ${((arrow.y - cell.y) * SQUARE) / 2}`
                )
            }
        })
        return {
            key: `${cellKey(road.cell)}/${road.rotation}/${road.shape}`,
            area: fillOf(cells),
            edge: outlineOf(cells),
            lane: lanes.join('')
        }
    }

    const roadworks = $derived(
        gameState.roads.filter((road) => road.underConstruction).map((road) => roadworkOf(road))
    )

    type Stack = { good: Good; count: number }

    function stacksOf(demand: Goods | undefined): Stack[] {
        if (!demand) return []
        return GOODS.filter((good) => demand[good] > 0).map((good) => ({
            good,
            count: demand[good]
        }))
    }

    const houses = $derived(
        board.houses().map((house) => ({
            ...house,
            label: houseLabel(house.house),
            box: boxOf(house.cells),
            garden: house.gardenCells.length > 0 ? boxOf(house.gardenCells) : undefined,
            spots: demandSpots(
                boxOf(house.cells),
                house.gardenCells.length > 0 ? boxOf(house.gardenCells) : undefined
            ),
            demand: house.apartment ? [] : demandTokens(gameState.demand[String(house.house)]),
            // An apartment building takes any amount, so its demand is counted, not laid out.
            stacks: house.apartment ? stacksOf(gameState.demand[String(house.house)]) : []
        }))
    )

    function demandTokens(demand: Goods | undefined): Good[] {
        if (!demand) return []
        return GOODS.flatMap((good) => Array.from({ length: demand[good] }, () => good))
    }

    const coffeeShops = $derived(
        gameState.coffeeShops.map((shop) => ({
            ...shop,
            at: corner(shop.cell),
            chain: session.chain(shop.playerId)
        }))
    )

    const movableShops = $derived(
        coffeeShops.filter((shop) => session.movableShops.includes(shop.id))
    )

    function offrampOf(cells: readonly Point[]) {
        const box = boxOf(cells)
        return { key: cells.map(cellKey).join(';'), box, upright: box.height > box.width }
    }

    const offramps = $derived(gameState.offramps.map((offramp) => offrampOf(offramp.cells)))

    const roadworkMarks = $derived(gameState.roadworks.map((cell) => corner(cell)))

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
            .filter(
                (campaign) =>
                    campaign.cell !== undefined && !liesOffTheMap(campaignTile(campaign.tile).kind)
            )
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
        second?: Good
        turns?: number
        placedBy?: string
        band: string
        plaque: BoundingBox
        tag: BoundingBox
        secondTag?: BoundingBox
        sideways: boolean
        ghost: boolean
    }

    function planeOf(
        tileNumber: number,
        flight: Flight,
        goods: { good: Good; second?: Good },
        placedBy: string | undefined,
        turns: number | undefined,
        ghost: boolean
    ): Plane {
        const tile = campaignTile(tileNumber)
        const squares = planeSquares(board, flight, tile.width, goods.second !== undefined)
        const berth = boxOf(squares)
        const plaque = {
            x: berth.x + 1,
            y: berth.y + 1,
            width: berth.width - 2,
            height: berth.height - 2
        }
        const upright = plaque.height > plaque.width
        // The goods stand at one end of the plaque, the second close beside the first, which
        // leaves the end the tile's number is printed at clear.
        const end = {
            x: plaque.x,
            y: plaque.y + plaque.height - PLAQUE,
            width: PLAQUE,
            height: PLAQUE
        }
        const { sticker } = campaignMark(goods.good, end, false)
        const beside = upright
            ? { ...end, y: sticker.y - PLANE_GOODS_GAP - PLAQUE + STICKER_INSET }
            : { ...end, x: sticker.x + sticker.width - STICKER_INSET + PLANE_GOODS_GAP }
        return {
            tile: tileNumber,
            ...goods,
            band: outlineBand(board.flightCells(flight, tile.width)),
            plaque,
            tag: end,
            ...(goods.second === undefined ? {} : { secondTag: beside }),
            sideways: upright,
            ghost,
            ...(placedBy !== undefined ? { placedBy } : {}),
            ...(turns !== undefined ? { turns } : {})
        }
    }

    // The rows or columns under an airplane, as one closed shape for each run of squares.
    function outlineBand(cells: readonly Point[]): string {
        const box = boxOf(cells)
        return cells.length * SQUARE * SQUARE === box.width * box.height
            ? `M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`
            : fillOf(cells)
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
        // The art is never shrunk to fit. A tile printed longer than its plaque, the single
        // square with one good, is cropped to the end that carries its number.
        const image = coverFromTop(frame, printedTileSize(campaignTile(shown.tile)))
        return {
            clip: `${boardId}-plane-${shown.tile}${shown.ghost ? '-ghost' : ''}`,
            transform: shown.sideways
                ? `translate(${middle.x} ${middle.y}) rotate(-90) translate(${-frame.width / 2} ${-frame.height / 2})`
                : `translate(${plaque.x + PLAQUE_RIM} ${plaque.y + PLAQUE_RIM})`,
            frame,
            image: { ...image, x: frame.width - image.width }
        }
    }

    const planes: Plane[] = $derived(
        gameState.campaigns.flatMap((campaign) =>
            campaign.flight
                ? [
                      planeOf(
                          campaign.tile,
                          campaign.flight,
                          {
                              good: campaign.good,
                              ...(campaign.secondGood ? { second: campaign.secondGood } : {})
                          },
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
                  { good: ghost.good, ...(ghost.second ? { second: ghost.second } : {}) },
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
        return boxOf([target.cell])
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

    // The rural area is served at the offramp its dinner drove in by.
    function ruralStop(sale: Sale) {
        if (sale.house !== RURAL_AREA) return undefined
        const [winner] = sale.offers
        const cells = winner ? [winner.route.to] : session.board.offramps()
        if (cells.length === 0) return undefined
        return { box: boxOf(cells), garden: undefined, cells, gardenCells: [] }
    }

    type Routed = Pick<Offer, 'playerId' | 'route'>
    type QuoteTag = {
        playerId: string
        box: BoundingBox
        size: RectangleDimensions
        line: QuoteLine
        shift: number
        note?: string
        served: boolean
    }

    // A bead sits on every tile border a drive crosses, which is what its distance counts.
    function drivesOf(routes: readonly Routed[], servedId: string | undefined) {
        const beads = new Map<string, Point>()
        const drives = routes.map(({ playerId, route }) => {
            const cells = [route.from, ...route.road, route.to]
            const steps = cells.slice(1).map((cell, index) => ({
                border: between(center(cells[index]), center(cell)),
                crossed: session.board.crossing(cells[index], cell) > 0
            }))
            for (const step of steps) {
                if (step.crossed) beads.set(`${step.border.x},${step.border.y}`, step.border)
            }
            const door = steps[0].border
            const curb = steps[steps.length - 1].border
            return {
                playerId,
                color: session.chain(playerId).fill,
                served: playerId === servedId,
                stops: [door, ...route.road.map(center), curb]
            }
        })
        // Where drives share a road they run next to one another, each in a lane of its own.
        // Many of them make for narrower lines, so that six still fit on a road.
        const narrow = drives.length > 4 ? DRIVE.slim : DRIVE.narrow
        const widths = drives.map((drive) => (drive.served ? DRIVE.wide : narrow))
        const lanes = driveLanes(
            drives.map((drive, index) => ({ points: drive.stops, width: widths[index] })),
            DRIVE.gap
        )
        return {
            drives: drives.map((drive, index) => {
                const lane = lanes[index]
                return {
                    ...drive,
                    width: widths[index],
                    path: lane
                        .map((point, at) => `${at === 0 ? 'M' : 'L'}${point.x} ${point.y}`)
                        .join(''),
                    door: lane[0],
                    curb: lane[lane.length - 1]
                }
            }),
            beads: [...beads.values()]
        }
    }

    // In map units: the lines of the drives, the wide one for the chain that served.
    const DRIVE = { wide: 8, narrow: 3.5, slim: 2.8, gap: 1, casing: 3 }

    // The restaurant each drive leaves from, where its quote stands.
    function standsOf(routes: readonly Routed[]) {
        return routes.map(({ route }) =>
            restaurants.find((restaurant) =>
                restaurantCells(restaurant.cell).some((cell) => sameCell(cell, route.from))
            )
        )
    }

    function roadBoxes(routes: readonly Routed[]): BoundingBox[] {
        return routes.flatMap(({ route }) => route.road.map((cell) => boxOf([cell])))
    }

    // Tags keep their size on screen however far the map is zoomed out.
    const tagZoom = $derived(Math.max(0.6, Math.min(3, 1 / viewScale)))
    const beadSize = $derived(Math.min(7, Math.max(3.4, 4 * tagZoom)))

    function quoteTag(
        playerId: string,
        around: BoundingBox,
        line: QuoteLine,
        note: string | undefined,
        served: boolean,
        taken: BoundingBox[]
    ): QuoteTag {
        const size =
            note === undefined
                ? { width: line.width, height: QUOTE.height }
                : { width: Math.max(line.width, QUOTE.noted.width), height: QUOTE.noted.height }
        const box = placeTag(
            around,
            { width: size.width * tagZoom, height: size.height * tagZoom },
            taken,
            map
        )
        taken.push(box)
        return {
            playerId,
            box,
            size,
            line,
            shift: (size.width - line.width) / 2,
            served,
            ...(note === undefined ? {} : { note })
        }
    }

    const delivery = $derived.by(() => {
        const sale = session.delivery
        const home = sale
            ? (houses.find((house) => house.house === sale.house) ?? ruralStop(sale))
            : undefined
        if (!sale || !home) return undefined
        const zoom = tagZoom
        const stands = standsOf(sale.offers)
        const lot = home.garden ? boxOf([...home.cells, ...home.gardenCells]) : home.box
        const taken = [
            lot,
            ...stands.flatMap((stand) => (stand ? [stand.box] : [])),
            ...roadBoxes(sale.offers)
        ]
        const sold = sale.playerId !== undefined
        const wanted: { good: Good; count: number; x: number; width: number; end: number }[] = []
        for (const { good, count } of sold ? servedGoods(sale) : wantedGoods(sale.demand)) {
            const start = wanted.at(-1)?.end ?? 7
            const x = start + (count > 1 ? BILL.count : 0)
            const width = BILL.good * GOOD_ASPECT[good]
            wanted.push({ good, count, x, width, end: x + width + 5 })
        }
        const earned = sold ? `+${money(sale.income)}` : 'NO SALE'
        const earnedAt = wanted.at(-1)?.end ?? 7
        const factor = sold ? saleFactor(sale) : undefined
        const factorText = factor ? `${factor.why.toUpperCase()} ×${factor.times}` : undefined
        const gardenAt = earnedAt + earned.length * 7 + 4
        const billWidth = sold
            ? gardenAt + (factorText ? factorText.length * 4.6 + 5 : 3)
            : earnedAt + earned.length * 5.6 + 7
        const bill = placeTag(
            lot,
            { width: billWidth * zoom, height: BILL.height * zoom },
            taken,
            map
        )
        taken.push(bill)
        // Each place the house bought a coffee at on its way: framed like the house, with what
        // the cup brought in. A place it passed up, its ways there being as good as each other,
        // is framed in dashes and says so.
        const cups = [
            ...sale.coffees.map((cup) => ({
                ...cup,
                text: `+${money(cup.income)}`,
                passedUp: false
            })),
            ...sale.coffeePassedUp.map((place) => ({ ...place, text: 'TIED', passedUp: true }))
        ].map(({ placeId, cells, text, passedUp }) => {
            const box = boxOf(cells)
            const size = passedUp ? CUP.word : CUP.sum
            const width = CUP.pad + CUP.art + 3 + text.length * size.letter + CUP.pad
            const tag = placeTag(
                box,
                { width: width * zoom, height: BILL.height * zoom },
                taken,
                map
            )
            taken.push(box, tag)
            return { placeId, box, tag, width, text, font: size.font, passedUp }
        })
        const tie = tieNote(sale.offers)
        const quotes = sale.offers.flatMap((offer, index) => {
            const stand = stands[index]
            if (!stand) return []
            const served = offer.playerId === sale.playerId
            const note =
                served && tie !== undefined ? `Tie · ${tie}` : offerMenu(offer, sale.offers)
            const line = quoteLine(
                money(offer.price),
                offer.distance,
                offer.nearer,
                String(offerSum(offer))
            )
            return [quoteTag(offer.playerId, stand.box, line, note, served, taken)]
        })
        return {
            boxes: [home.box, ...(home.garden ? [home.garden] : [])],
            ...drivesOf(sale.offers, sale.playerId),
            bill: {
                box: bill,
                width: billWidth,
                wanted,
                earned,
                earnedAt,
                sold,
                factorAt: factorText ? gardenAt : undefined,
                factorText
            },
            word: undefined,
            quotes,
            prices: [],
            cups
        }
    })

    // A house asked about while the map waits for nothing: the drive each chain would make to
    // it and what an item would come to there, a range while a price is still open.
    const inquiry = $derived.by(() => {
        const asked = session.houseQuotes
        if (!asked) return undefined
        const home = houses.find((house) => house.house === asked.house)
        const boxes = home
            ? [home.box, ...(home.garden ? [home.garden] : [])]
            : ruralArea
              ? [{ ...ruralArea.tile, width: OUTSIDE.tile, height: OUTSIDE.tile }]
              : []
        const [lot] = home?.garden ? [boxOf([...home.cells, ...home.gardenCells])] : boxes
        if (!lot) return undefined
        const stands = standsOf(asked.quotes)
        const taken = [
            lot,
            ...stands.flatMap((stand) => (stand ? [stand.box] : [])),
            ...roadBoxes(asked.quotes)
        ]
        // What the house would count at each chain: the total, and under it the waitresses
        // where the chain has or may have any. The tag sits across the edge of the restaurant
        // the drive leaves from, on the side away from its door, so the logo still shows.
        const prices = asked.quotes.flatMap((quote, index) => {
            const stand = stands[index]
            if (!stand) return []
            const way = quote.distance - quote.nearer
            const total = priceText({ low: quote.price.low + way, high: quote.price.high + way })
            const waiting = quote.waitresses.high > 0 ? spanText(quote.waitresses) : undefined
            const waitWidth = waiting ? PRICE.face + 3 + waiting.length * PRICE.digit : 0
            const size = {
                width: Math.max(total.length * PRICE.letter, waitWidth) + 2 * PRICE.pad,
                height: PRICE.height + (waiting ? PRICE.wait : 0)
            }
            const doorBelow = quote.route.from.y > stand.cell.y
            const sum = `${priceText(quote.price)} + ${quote.distance} away${
                quote.nearer > 0 ? ` − ${quote.nearer}` : ''
            }`
            return [
                {
                    playerId: quote.playerId,
                    at: straddleTag(
                        stand.box,
                        { width: size.width * tagZoom, height: size.height * tagZoom },
                        doorBelow ? 'top' : 'bottom',
                        table
                    ),
                    total,
                    waiting,
                    waitAt: (size.width - waitWidth) / 2,
                    ...size,
                    ring: session.chain(quote.playerId).fill,
                    told: `${session.nameOf(quote.playerId)}: ${sum} = ${total}${
                        waiting ? `, waitresses ${waiting}` : ''
                    }`
                }
            ]
        })
        const word = prices.length === 0 ? 'NO SERVICE' : undefined
        const wordSize = { width: (word?.length ?? 0) * 5.4 + 14, height: QUOTE.height }
        return {
            boxes,
            ...drivesOf(asked.quotes, undefined),
            bill: undefined,
            word: word
                ? {
                      text: word,
                      ...wordSize,
                      box: placeTag(
                          lot,
                          { width: wordSize.width * tagZoom, height: wordSize.height * tagZoom },
                          taken,
                          table
                      )
                  }
                : undefined,
            quotes: [],
            prices,
            cups: []
        }
    })

    const shownDrives = $derived(delivery ?? inquiry)

    // In the units they keep on screen.
    const QUOTE = { height: 20, noted: { width: 86, height: 31 } }
    const PRICE = { height: 22, wait: 19, letter: 7.6, digit: 7.1, pad: 6.5, face: 15 }
    const BILL = { height: 20, good: 12, count: 13 }
    const CUP = {
        pad: 6,
        art: BILL.good * GOOD_ASPECT[Good.Coffee],
        sum: { font: 13, letter: 7 },
        word: { font: 10, letter: 6.2 }
    }

    const movable = $derived(
        restaurants.filter((restaurant) => session.movable.includes(restaurant.id))
    )

    function pressKey(event: KeyboardEvent, press: () => void) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        press()
    }

    const PLAQUE = MARGIN - 2
    const PLANE_GOODS_GAP = 1
    const STICKER_INSET = 1.5
    const BILLBOARD_STICKER = 26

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
        const inset = STICKER_INSET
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

    const ghostTile = $derived.by(() => {
        if (ghost?.kind !== 'map-tile') return undefined
        return {
            x: ghost.tile.column * TILE,
            y: ghost.tile.row * TILE,
            tileId: ghost.tile.tileId,
            rotation: ghost.tile.rotation
        }
    })

    const ghostRoad = $derived(ghost?.kind === 'road' ? roadworkOf(ghost.road) : undefined)
    const ghostPark = $derived(
        ghost?.kind === 'park'
            ? { park: ghost.park, edge: outlineOf(parkCells(ghost.park)) }
            : undefined
    )
    const ghostOfframp = $derived(ghost?.kind === 'offramp' ? offrampOf(ghost.cells) : undefined)
    // An offramp is three squares with a mark on each: those under the one chosen would hide it.
    const anchors = $derived.by(() => {
        if (ghost?.kind !== 'offramp') return session.anchors
        const covered = new Set(ghost.cells.map(cellKey))
        return session.anchors.filter((cell) => !covered.has(cellKey(cell)))
    })
    const ghostShop = $derived(
        ghost?.kind === 'coffee-shop' ? { at: corner(ghost.cell), chain: ghost.chain } : undefined
    )

    // Beside the map: the rural area with its giant billboards, and the gourmet guides.
    const OUTSIDE = OUT_OF_TOWN

    type Offside = { tile: number; good: Good; turns?: number; ghost: boolean }

    function offsideCampaigns(kind: CampaignKind): Offside[] {
        const placed = gameState.campaigns
            .filter((campaign) => campaignTile(campaign.tile).kind === kind)
            .map((campaign) => ({
                tile: campaign.tile,
                good: campaign.good,
                ghost: false,
                ...(campaign.turns !== undefined ? { turns: campaign.turns } : {})
            }))
        const planned =
            ghost?.kind === 'out-of-town' && campaignTile(ghost.tile).kind === kind
                ? [
                      {
                          tile: ghost.tile,
                          good: ghost.good,
                          ghost: true,
                          ...(session.willBeEternal ? {} : { turns: session.campaignLength })
                      }
                  ]
                : []
        return [...placed, ...planned]
    }

    // Each giant billboard lies along a side of the rural area tile, its foot against the tile:
    // the first along the top, the rest a quarter turn on each.
    const ruralArea = $derived.by(() => {
        const at = session.outOfTownLayout.rural
        if (!at) return undefined
        const tile = { x: at.x + OUTSIDE.billboard, y: at.y + OUTSIDE.billboard }
        const middle = { x: tile.x + OUTSIDE.tile / 2, y: tile.y + OUTSIDE.tile / 2 }
        const reach = (OUTSIDE.tile + OUTSIDE.billboard) / 2
        return {
            tile,
            middle,
            billboards: offsideCampaigns(CampaignKind.GiantBillboard).map((entry) => {
                const side = entry.tile - GIANT_BILLBOARDS[0].number
                const turn = (side * Math.PI) / 2
                return {
                    ...entry,
                    turn: side * 90,
                    at: {
                        x: middle.x + Math.sin(turn) * reach,
                        y: middle.y - Math.cos(turn) * reach
                    }
                }
            }),
            // The rural area takes any amount, so each good it wants lies on the tile once,
            // with its count.
            wants: stacksOf(gameState.demand[String(RURAL_AREA)]).map((stack, index) => ({
                ...stack,
                at: {
                    x: tile.x + OUTSIDE.tile * (0.27 + 0.46 * (index % 2)),
                    y: tile.y + OUTSIDE.tile * (0.74 - 0.46 * Math.floor(index / 2))
                }
            }))
        }
    })

    // Drawn as squares of the map and scaled up to their size on the table.
    const gourmetGuides = $derived.by(() => {
        const at = session.outOfTownLayout.guides
        if (!at) return undefined
        return {
            place: `translate(${at.x} ${at.y}) scale(${OUTSIDE.guide / SQUARE})`,
            books: offsideCampaigns(CampaignKind.GourmetGuide).map((entry) => {
                const slot = entry.tile - GOURMET_GUIDES[0].number
                return {
                    ...entry,
                    box: {
                        x: (slot % 2) * SQUARE,
                        y: Math.floor(slot / 2) * SQUARE,
                        width: SQUARE,
                        height: SQUARE
                    }
                }
            })
        }
    })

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
            const home = board.tileOf(cell)
            const reached = tiles.filter(
                (tile) =>
                    Math.abs(tile.x / TILE - home.x) <= 1 && Math.abs(tile.y / TILE - home.y) <= 1
            )
            const squares = reached.flatMap((tile) =>
                rectCells({ x: tile.x / SQUARE, y: tile.y / SQUARE }, TILE_SIZE, TILE_SIZE)
            )
            return { reach: { area: fillOf(squares), edge: outlineOf(squares) } }
        }
        if (kind !== CampaignKind.Mailbox) return {}
        const block = [...board.block(cells)].map((key) => {
            const [x, y] = key.split(',').map(Number)
            return { x, y }
        })
        return { reach: { area: fillOf(block), edge: outlineOf(block) } }
    }
</script>

{#snippet number(
    value: number | string,
    x: number,
    y: number,
    radius: number,
    size: number = radius * 1.25
)}
    <circle cx={x} cy={y} r={radius} class="fc-number-disc"></circle>
    <text {x} y={y + size * CAPS_SHIFT} class="fc-number" font-size={size}>{value}</text>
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
    {@const art = planeArt(shown)}
    <g class="plane" class:ghost={shown.ghost}>
        {#if shown.placedBy !== undefined}
            <path d={shown.band} class="band-casing"></path>
        {/if}
        <path
            d={shown.band}
            class="band"
            class:placed={shown.placedBy !== undefined}
            style:--placed-by={shown.placedBy}
        ></path>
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
        {@render campaignTag(shown.good, shown.turns, campaignMark(shown.good, shown.tag, false))}
        {#if shown.second !== undefined && shown.secondTag}
            {@render campaignTag(
                shown.second,
                shown.turns,
                campaignMark(shown.second, shown.secondTag, false)
            )}
        {/if}
    </g>
{/snippet}

{#snippet stack(entry: Stack, x: number, y: number)}
    {@const width = Math.min(26, 20 * GOOD_ASPECT[entry.good])}
    <rect {x} {y} width="38" height="38" rx="5" class="stack"></rect>
    <image
        href={GOOD_ART[entry.good]}
        x={x + 19 - width / 2}
        y={y + 3}
        {width}
        height="19"
        preserveAspectRatio="xMidYMid meet"
    ></image>
    <text x={x + 19} y={y + 30 + 13 * CAPS_SHIFT} class="tag-text" font-size="13"
        >{entry.count}</text
    >
{/snippet}

{#snippet counted(entry: Stack, at: Point)}
    {@const size = stickerSize(entry.good)}
    {@const width = Math.max(15, 8 + 6.2 * String(entry.count).length)}
    <image
        href={GOOD_STICKER_ART[entry.good]}
        x={at.x - size.width / 2}
        y={at.y - size.height / 2}
        width={size.width}
        height={size.height}
        preserveAspectRatio="none"
    ></image>
    <rect x={at.x + 18.5 - width} y={at.y + 3.5} {width} height="15" rx="7.5" class="fc-number-disc"
    ></rect>
    <text
        x={at.x + 18.5 - width / 2}
        y={at.y + 11 + 11 * CAPS_SHIFT}
        class="fc-number"
        font-size="11">{entry.count}</text
    >
{/snippet}

{#snippet coffeeShop(chain: Chain)}
    <rect width={SQUARE} height={SQUARE} rx="4" class="plot"></rect>
    <image href={chain.art.coffee} x="3" y="3" width={SQUARE - 6} height={SQUARE - 6}></image>
    <rect
        x="2"
        y="2"
        width={SQUARE - 4}
        height={SQUARE - 4}
        rx="3"
        fill="none"
        stroke={chain.fill}
        stroke-width="3"
    ></rect>
{/snippet}

{#snippet freeway(shown: { box: BoundingBox; upright: boolean })}
    <g transform={tileTurn(shown.box, shown.upright)}>
        <image href={FREEWAY_ART} width={SQUARE * 3} height={SQUARE} preserveAspectRatio="none"
        ></image>
    </g>
{/snippet}

{#snippet parkPiece(park: ParkPlan)}
    {@const size = parkArtSize(park.shape)}
    <g transform={parkTurn(park)}>
        <image
            href={PARK_TILE_ART[park.shape]}
            x={-SQUARE / 2}
            y={-SQUARE / 2}
            width={size.width}
            height={size.height}
            preserveAspectRatio="none"
        ></image>
    </g>
{/snippet}

{#snippet roadwork(shown: Roadwork)}
    <path d={shown.area} class="fc-map-road"></path>
    <path d={shown.lane} class="fc-map-lane"></path>
    <path d={shown.edge} class="barrier-casing"></path>
    <path d={shown.edge} class="barrier"></path>
{/snippet}

{#snippet guideBook(entry: Offside & { box: BoundingBox })}
    <image
        class:ghost-piece={entry.ghost}
        href={CAMPAIGN_ART[entry.tile]}
        x={entry.box.x}
        y={entry.box.y}
        width={entry.box.width}
        height={entry.box.height}
        preserveAspectRatio="none"
    ></image>
    <rect
        x={entry.box.x}
        y={entry.box.y}
        width={entry.box.width}
        height={entry.box.height}
        class={entry.ghost ? 'ghost-edge' : 'fc-piece-edge'}
    ></rect>
    {@render campaignTag(entry.good, entry.turns, campaignMark(entry.good, entry.box, false))}
{/snippet}

<svg
    class="board"
    data-testid="fcm-board"
    viewBox="{table.x} {table.y} {table.width} {table.height}"
    width={table.width}
    height={table.height}
    role="img"
    aria-label="The town"
>
    {#each tiles as tile (`${tile.x}/${tile.y}`)}
        <rect
            x={tile.x - 6}
            y={tile.y - 6}
            width={TILE + 12}
            height={TILE + 12}
            rx="4"
            class="map-edge"
        ></rect>
    {/each}
    {#each tiles as tile (`${tile.x}/${tile.y}`)}
        <rect x={tile.x} y={tile.y} width={TILE} height={TILE} class="paper"></rect>
    {/each}

    <MapGround {ground} parkArt={printedParks} />
    {#each tiles as tile (`${tile.x}/${tile.y}`)}
        <rect x={tile.x} y={tile.y} width={TILE} height={TILE} class="tile-edge"></rect>
    {/each}

    {#each laidParks as shown (shown.key)}
        {@render parkPiece(shown.park)}
        <path d={shown.edge} class="fc-piece-edge"></path>
    {/each}
    {#each roadworks as shown (shown.key)}
        {@render roadwork(shown)}
    {/each}
    {#each roadworkMarks as at (`${at.x}/${at.y}`)}
        <image href={ROADWORKS_ART} x={at.x + 6} y={at.y + 7.5} width="28" height="25"></image>
        <rect x={at.x + 6} y={at.y + 7.5} width="28" height="25" rx="2" class="fc-piece-edge"
        ></rect>
    {/each}

    {#each houses as house (house.house)}
        <HousePiece
            box={house.box}
            garden={house.garden}
            apartment={house.apartment}
            label={house.label}
            reached={reached.has(house.house)}
        />
        {#each house.stacks as entry, index (entry.good)}
            {@render stack(
                entry,
                house.box.x + 3 + Math.floor(index / 3) * 40,
                house.box.y + 3 + (index % 3) * 38.5
            )}
        {/each}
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
            class="fc-piece-edge"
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
            <rect width={SQUARE * 2} height={SQUARE * 2} rx="5" class="fc-piece-edge"></rect>
            {@render doorMark(restaurant.turn)}
            {#each restaurant.driveIn as turn (turn)}
                {@render doorMark(turn)}
            {/each}
            {#if !restaurant.open}
                {@render soonBand()}
            {/if}
        </g>
    {/each}

    {#each coffeeShops as shop (shop.id)}
        <g transform="translate({shop.at.x} {shop.at.y})">
            {@render coffeeShop(shop.chain)}
            <rect width={SQUARE} height={SQUARE} rx="4" class="fc-piece-edge"></rect>
        </g>
    {/each}

    {#each offramps as shown (shown.key)}
        {@render freeway(shown)}
        <rect
            x={shown.box.x}
            y={shown.box.y}
            width={shown.box.width}
            height={shown.box.height}
            rx="3"
            class="fc-piece-edge"
        ></rect>
    {/each}

    {#if ruralArea}
        {@const rural = ruralArea}
        <image
            href={RURAL_AREA_ART}
            x={rural.tile.x}
            y={rural.tile.y}
            width={OUTSIDE.tile}
            height={OUTSIDE.tile}
        ></image>
        <rect
            x={rural.tile.x}
            y={rural.tile.y}
            width={OUTSIDE.tile}
            height={OUTSIDE.tile}
            class="fc-piece-edge"
        ></rect>
        {#each rural.billboards as entry (entry.tile)}
            {@const sticker = stickerSize(entry.good)}
            {@const fit = BILLBOARD_STICKER / Math.max(sticker.width, sticker.height)}
            <g transform="rotate({entry.turn} {rural.middle.x} {rural.middle.y})">
                <image
                    class:ghost-piece={entry.ghost}
                    href={CAMPAIGN_ART[entry.tile]}
                    x={rural.tile.x}
                    y={rural.tile.y - OUTSIDE.billboard}
                    width={OUTSIDE.tile}
                    height={OUTSIDE.billboard}
                    preserveAspectRatio="none"
                ></image>
                <rect
                    x={rural.tile.x}
                    y={rural.tile.y - OUTSIDE.billboard}
                    width={OUTSIDE.tile}
                    height={OUTSIDE.billboard}
                    class={entry.ghost ? 'ghost-edge' : 'fc-piece-edge'}
                ></rect>
            </g>
            <image
                href={GOOD_STICKER_ART[entry.good]}
                x={entry.at.x - (sticker.width * fit) / 2}
                y={entry.at.y - (sticker.height * fit) / 2}
                width={sticker.width * fit}
                height={sticker.height * fit}
                preserveAspectRatio="none"
            ></image>
        {/each}
        {#each rural.wants as entry (entry.good)}
            {@render counted(entry, entry.at)}
        {/each}
    {/if}
    {#if gourmetGuides}
        <g transform={gourmetGuides.place}>
            {#each gourmetGuides.books as entry (entry.tile)}
                {@render guideBook(entry)}
            {/each}
        </g>
    {/if}

    {#if shownDrives}
        {@const delivery = shownDrives}
        {#each delivery.boxes as box (`${box.x}/${box.y}`)}
            <rect x={box.x} y={box.y} width={box.width} height={box.height} class="delivered"
            ></rect>
        {/each}
        {#each delivery.cups as cup (cup.placeId)}
            <rect
                x={cup.box.x}
                y={cup.box.y}
                width={cup.box.width}
                height={cup.box.height}
                class="delivered"
                class:passed-up={cup.passedUp}
            ></rect>
        {/each}
        <g class="drives">
            {#each delivery.drives as drive (drive.playerId)}
                <path
                    d={drive.path}
                    class="drive-casing"
                    style:stroke-width={drive.width + DRIVE.casing}
                ></path>
            {/each}
            {#each delivery.drives as drive (drive.playerId)}
                <path
                    d={drive.path}
                    class="drive-line"
                    stroke={drive.color}
                    style:stroke-width={drive.width}
                ></path>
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
            {#each delivery.beads as bead (`${bead.x},${bead.y}`)}
                <circle cx={bead.x} cy={bead.y} r={beadSize} class="drive-bead"></circle>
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

    {#if ghostTile}
        <g transform="translate({ghostTile.x} {ghostTile.y})">
            <g class="ghost-piece">
                <MapTileArt tileId={ghostTile.tileId} rotation={ghostTile.rotation} />
            </g>
            <rect width={TILE} height={TILE} class="ghost-edge"></rect>
        </g>
    {/if}
    {#if ghostRoad}
        <g class="ghost-piece">{@render roadwork(ghostRoad)}</g>
    {/if}
    {#if ghostPark}
        <g class="ghost-piece">{@render parkPiece(ghostPark.park)}</g>
        <path d={ghostPark.edge} class="ghost-edge"></path>
    {/if}
    {#if ghostOfframp}
        <g class="ghost-piece">{@render freeway(ghostOfframp)}</g>
        <rect
            x={ghostOfframp.box.x}
            y={ghostOfframp.box.y}
            width={ghostOfframp.box.width}
            height={ghostOfframp.box.height}
            rx="3"
            class="ghost-edge"
        ></rect>
    {/if}
    {#if ghostShop}
        <g transform="translate({ghostShop.at.x} {ghostShop.at.y})">
            <g class="ghost-piece">{@render coffeeShop(ghostShop.chain)}</g>
            <rect width={SQUARE} height={SQUARE} rx="4" class="ghost-edge"></rect>
        </g>
    {/if}
    {#if session.spot && !ghost}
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

    {#each anchors as cell (cellKey(cell))}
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

    <!-- Over the marked squares, which would otherwise dot the tags. -->
    {#if shownDrives}
        {@const delivery = shownDrives}
        <g class="delivery-tags">
            {#if delivery.bill}
                {@const bill = delivery.bill}
                <g transform="translate({bill.box.x} {bill.box.y}) scale({tagZoom})">
                    <rect
                        width={bill.width}
                        height={BILL.height}
                        rx={BILL.height / 2}
                        class="bill"
                        class:unsold={!bill.sold}
                    ></rect>
                    {#each bill.wanted as want (want.good)}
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
                        x={bill.earnedAt}
                        y={BILL.height / 2 + (bill.sold ? 13 : 10) * CAPS_SHIFT}
                        class="bill-text"
                        font-size={bill.sold ? 13 : 10}>{bill.earned}</text
                    >
                    {#if bill.factorAt !== undefined}
                        <text
                            x={bill.factorAt}
                            y={BILL.height / 2 + 7.5 * CAPS_SHIFT}
                            class="bill-text small"
                            font-size="7.5">{bill.factorText}</text
                        >
                    {/if}
                </g>
            {/if}
            {#each delivery.cups as cup (cup.placeId)}
                <g transform="translate({cup.tag.x} {cup.tag.y}) scale({tagZoom})">
                    <rect
                        width={cup.width}
                        height={BILL.height}
                        rx={BILL.height / 2}
                        class="bill"
                        class:unsold={cup.passedUp}
                    ></rect>
                    <image
                        href={GOOD_ART[Good.Coffee]}
                        x={CUP.pad}
                        y={(BILL.height - BILL.good) / 2}
                        width={CUP.art}
                        height={BILL.good}
                        preserveAspectRatio="xMidYMid meet"
                    ></image>
                    <text
                        x={CUP.pad + CUP.art + 3}
                        y={BILL.height / 2 + cup.font * CAPS_SHIFT}
                        class="bill-text"
                        class:spaced={cup.passedUp}
                        font-size={cup.font}>{cup.text}</text
                    >
                </g>
            {/each}
            {#if delivery.word}
                {@const word = delivery.word}
                <g transform="translate({word.box.x} {word.box.y}) scale({tagZoom})">
                    <rect width={word.width} height={word.height} rx="10" class="bill unsold"
                    ></rect>
                    <text
                        x={word.width / 2}
                        y={word.height / 2 + 10 * CAPS_SHIFT}
                        class="bill-text word"
                        font-size="10">{word.text}</text
                    >
                </g>
            {/if}
            {#each delivery.prices as price (price.playerId)}
                <g
                    transform="translate({price.at.x} {price.at.y}) scale({tagZoom})"
                    class="price-tag"
                >
                    <title>{price.told}</title>
                    <rect
                        x="-2.5"
                        y="-2.5"
                        width={price.width + 5}
                        height={price.height + 5}
                        rx="8"
                        fill={price.ring}
                        class="price-ring"
                    ></rect>
                    <rect width={price.width} height={price.height} rx="5.5" class="price-total"
                    ></rect>
                    <text
                        x={price.width / 2}
                        y={PRICE.height / 2 + 15 * CAPS_SHIFT}
                        class="price-text"
                        font-size="15">{price.total}</text
                    >
                    {#if price.waiting}
                        <path
                            d="M0 {PRICE.height}H{price.width}V{price.height -
                                5.5}a5.5 5.5 0 0 1 -5.5 5.5H5.5a5.5 5.5 0 0 1 -5.5 -5.5Z"
                            class="price-waiting"
                        ></path>
                        <image
                            href={WAITRESS_FACE_ART}
                            x={price.waitAt}
                            y={PRICE.height + (PRICE.wait - PRICE.face) / 2}
                            width={PRICE.face}
                            height={PRICE.face}
                        ></image>
                        <text
                            x={price.waitAt + PRICE.face + 3}
                            y={PRICE.height + PRICE.wait / 2 + 14 * CAPS_SHIFT}
                            class="tag-text price-count"
                            font-size="14">{price.waiting}</text
                        >
                    {/if}
                </g>
            {/each}
            {#each delivery.quotes as quote (quote.playerId)}
                <g
                    transform="translate({quote.box.x} {quote.box.y}) scale({tagZoom})"
                    class="quote"
                    class:served={quote.served}
                >
                    <rect
                        width={quote.size.width}
                        height={quote.size.height}
                        rx="10"
                        class="quote-card"
                    ></rect>
                    <g transform="translate({quote.shift} 0)">
                        {#each quote.line.parts as part, index (index)}
                            <text
                                x={part.x}
                                y={10 + part.size * CAPS_SHIFT}
                                class="tag-text"
                                font-size={part.size}>{part.text}</text
                            >
                        {/each}
                    </g>
                    {#if quote.note}
                        <text
                            x={quote.size.width / 2}
                            y={24.5 + 7.5 * CAPS_SHIFT}
                            class="quote-label"
                            font-size="7.5">{quote.note.toUpperCase()}</text
                        >
                    {/if}
                </g>
            {/each}
        </g>
    {/if}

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

    {#each movableShops as shop (shop.id)}
        <rect
            x={shop.at.x + 2}
            y={shop.at.y + 2}
            width={SQUARE - 4}
            height={SQUARE - 4}
            rx="3"
            class="movable"
            class:moving={shop.id === session.movingShop?.id}
            role="button"
            tabindex="-1"
            aria-label="Move this coffee shop"
            onclick={() => session.chooseShop(shop.id)}
            onkeydown={(event) => pressKey(event, () => session.chooseShop(shop.id))}
        ></rect>
    {/each}

    {#if session.mapIdle}
        {#each houses as house (house.house)}
            {@const lot = house.garden ? boxOf([...house.cells, ...house.gardenCells]) : house.box}
            <rect
                x={lot.x}
                y={lot.y}
                width={lot.width}
                height={lot.height}
                class="press"
                role="button"
                tabindex="-1"
                aria-label="House {house.label}: what each chain would charge it"
                aria-pressed={session.houseQuotes?.house === house.house}
                onclick={() => session.askHouse(house.house)}
                onkeydown={(event) => pressKey(event, () => session.askHouse(house.house))}
                ><title>What each chain would charge house {house.label}</title></rect
            >
        {/each}
        {#if ruralArea}
            <rect
                x={ruralArea.tile.x}
                y={ruralArea.tile.y}
                width={OUTSIDE.tile}
                height={OUTSIDE.tile}
                class="press"
                role="button"
                tabindex="-1"
                aria-label="Rural area: what each chain would charge it"
                aria-pressed={session.houseQuotes?.house === RURAL_AREA}
                onclick={() => session.askHouse(RURAL_AREA)}
                onkeydown={(event) => pressKey(event, () => session.askHouse(RURAL_AREA))}
                ><title>What each chain would charge the rural area</title></rect
            >
        {/if}
    {/if}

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
    .barrier-casing {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 5;
        stroke-linecap: square;
        pointer-events: none;
    }
    .barrier {
        fill: none;
        stroke: var(--fc-mustard);
        stroke-width: 3;
        stroke-dasharray: 7 7;
        pointer-events: none;
    }
    .stack {
        fill: #fdf6e3;
        stroke: var(--fc-ink);
        stroke-width: 1.4;
    }
    .tile-edge {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.6;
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
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .drive-line {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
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
    .price-tag {
        pointer-events: auto;
    }
    .price-ring {
        stroke: var(--fc-ink);
        stroke-width: 1.2;
    }
    .price-total {
        fill: var(--fc-ink);
        stroke: var(--fc-ink);
        stroke-width: 1.5;
    }
    .price-waiting {
        fill: #b9a3d0;
        stroke: var(--fc-ink);
        stroke-width: 1.5;
    }
    .price-count {
        text-anchor: start;
    }
    .price-text {
        fill: #f7edd6;
        font-weight: 700;
        text-anchor: middle;
    }
    .bill-text.word {
        text-anchor: middle;
        letter-spacing: 0.5px;
    }
    .bill-text.spaced {
        letter-spacing: 0.5px;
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
    .delivered.passed-up {
        stroke-dasharray: 7 5;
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
