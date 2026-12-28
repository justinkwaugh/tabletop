import {
    Phase,
    WorkKind,
    edgeSides,
    tileOf,
    type Good,
    type HydratedRoadsAndBoatsGameState,
    type PlaceId,
    type Position,
    type TileId,
    type Transporter
} from '@tabletop/roads-and-boats'
import { anatomyOf, bankShift, middleOf, placeAt } from '$lib/map/anatomy.js'
import { arrange, type Arrangement, type Standing } from '$lib/map/arrangement.js'
import {
    add,
    alongSide,
    distance,
    edgeMiddle,
    hexCorners,
    isInside,
    sideMiddle,
    tileCenter,
    toward,
    type Point
} from '$lib/map/geometry.js'
import { bridgeSpan, crossing } from '$lib/map/ways.js'
import { standLayout } from '$lib/pieces/standLayout.js'
import { atPlace, atTile, placeWords, tileWords } from '$lib/words/landWords.js'
import { Travel, type Destination } from './movementDesk.svelte.js'
import type { LineWork } from './constructionDesk.svelte.js'
import { Kept } from './kept.svelte.js'
import { isJob } from './productionDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export type Spot = {
    readonly key: string
    readonly tile: TileId
    readonly place: PlaceId
    readonly at: Point
    readonly words: string
    readonly cost?: number
    readonly good?: Good
    readonly count?: number
    readonly waits?: boolean
    readonly press: () => void
}

export type Mark = {
    readonly tile: TileId
    readonly words: string
    readonly cost?: number
    readonly waits: boolean
    readonly spots: readonly Spot[]
    readonly press: () => void
}

const PIECE_REACH = 60
const SPOT_REACH = 60
// How wide a tile must be on screen before its parts can be pressed, by finger and by mouse.
const PRECISE = { touch: 96, mouse: 60 }

// A place as the end of a way, "the woods", and as where something is done, "in the woods".
type Where = { readonly to: string; readonly at: string }
type Told = (where: Where) => string

const TRAVEL_WORDS: Record<Travel, Told> = {
    [Travel.Drive]: ({ to }) => `Go to ${to}`,
    [Travel.Fly]: ({ to }) => `Fly over ${to}`,
    [Travel.Land]: ({ at }) => `Land ${at}`,
    [Travel.Train]: ({ to }) => `Take the train to ${to}`,
    [Travel.Unload]: ({ at }) => `Unload ${at}`,
    [Travel.Settle]: ({ at }) => `Geese go ashore ${at}`
}

const LINE_WORDS: Record<LineWork['kind'], string> = {
    [WorkKind.Road]: 'Build a road',
    [WorkKind.PowerLine]: 'Build a power line',
    [WorkKind.Bridge]: 'Build a bridge',
    [WorkKind.Wall]: 'Build a wall',
    [WorkKind.Demolition]: 'Break the wall'
}

export class MapDesk {
    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    // Where the map is seen, for what has to fit there.
    stage: HTMLElement | undefined

    // Runs ahead of the session's state while pieces move, so they are seen to arrive.
    pieces: HydratedRoadsAndBoatsGameState = $derived.by(() => this.session.gameState)
    // What stands somewhere stays there, so each arrangement starts from the one before.
    private arranged: Arrangement | undefined
    arrangement: Arrangement = $derived.by(
        () => (this.arranged = arrange(this.pieces, this.pieces.land(), this.arranged))
    )

    arrangementOf(state: HydratedRoadsAndBoatsGameState): Arrangement {
        return arrange(state, state.land(), this.arrangement)
    }

    source: TileId | undefined = $derived.by(() => {
        const { movement, flood, cargo } = this.session
        const mover = flood.refuges.length > 0 ? cargo.hand : movement.mover
        return mover ? tileOf(mover.place) : undefined
    })

    choosing: boolean = $derived.by(() => {
        const { movement, home, flood, production, construction } = this.session
        return [
            movement.destinations,
            home.places,
            flood.refuges,
            flood.homes,
            production.leaving,
            production.launching,
            construction.banks
        ].some((targets) => targets.length > 0)
    })

    private spotOf(position: Position): Point {
        const { land } = this.session
        const id = tileOf(position.place)
        if (position.dock !== undefined) {
            return add(
                add(tileCenter(id), sideMiddle(position.dock, -14)),
                alongSide(position.dock, bankShift(land, position.place, position.dock) * 58)
            )
        }
        return middleOf(land, position.place)
    }

    private destinationSpot(target: Destination): Spot {
        const { movement } = this.session
        const { place, dock } = target.at
        return {
            key: `${target.travel} ${place} ${dock ?? ''}`,
            tile: tileOf(place),
            place,
            at: this.spotOf(target.at),
            words:
                target.travel === Travel.Fly
                    ? this.flightWords(tileOf(place))
                    : this.wordsFor(TRAVEL_WORDS[target.travel], place, target.cost),
            cost: target.cost,
            waits: movement.isHeldUp(target),
            press: () => void movement.goTo(target)
        }
    }

    // Over a tile, not over one bank of its river.
    private flightWords(tile: TileId): string {
        const { gameState, land } = this.session
        const to = tileWords(gameState, land, tile, this.source)
        return TRAVEL_WORDS[Travel.Fly]({ to, at: to })
    }

    private spotAt(at: Position, told: Told, press: () => void): Spot {
        return {
            key: `position ${at.place} ${at.dock ?? ''}`,
            tile: tileOf(at.place),
            place: at.place,
            at: this.spotOf(at),
            words: this.wordsFor(told, at.place),
            press
        }
    }

    private wordsFor(told: Told, place: PlaceId, steps?: number): string {
        const { gameState, land } = this.session
        const words = told({
            to: placeWords(gameState, land, place, this.source),
            at: atPlace(gameState, land, place, this.source)
        })
        return steps === undefined ? words : `${words}, ${steps} ${steps === 1 ? 'step' : 'steps'}`
    }

    private choiceSpots: Spot[] = $derived.by(() => {
        const { movement, home, flood, production, construction } = this.session
        if (movement.destinations.length > 0) {
            return movement.destinations.map((target) => this.destinationSpot(target))
        }
        if (home.places.length > 0) {
            return home.places.map((place) =>
                this.spotAt(
                    { place },
                    ({ at }) => `Make your home ${at}`,
                    () => void home.settle(place)
                )
            )
        }
        if (flood.refuges.length > 0) {
            return flood.refuges.map((refuge) =>
                this.spotAt(
                    refuge,
                    ({ to }) => `Flee to ${to}`,
                    () => void flood.flee(refuge)
                )
            )
        }
        if (flood.homes.length > 0) {
            return flood.homes.map((place) =>
                this.spotAt(
                    { place },
                    ({ to }) => `Move your home to ${to}`,
                    () => void flood.moveHome(place)
                )
            )
        }
        if (production.leaving.length > 0) {
            return production.leaving.map((site) =>
                this.spotAt(
                    site,
                    ({ at }) => `Leave the load ${at}`,
                    () => production.leaveLoadAt(site)
                )
            )
        }
        if (production.launching.length > 0) {
            return production.launching.map((site) =>
                this.spotAt(
                    site,
                    ({ at }) => `Launch the boat ${at}`,
                    () => production.launchAt(site)
                )
            )
        }
        return construction.banks.map((place) =>
            this.spotAt(
                { place },
                ({ at }) => `Build ${at}`,
                () => void construction.buildOn(place)
            )
        )
    })

    marks: Mark[] = $derived.by(() => {
        const spots = this.choiceSpots
        if (spots.length > 0) return this.marksOf(spots)
        const { session } = this
        const { gameState, land } = session
        return [...new Set(this.busyTiles())].map((tile) => ({
            tile,
            words: this.capitalized(tileWords(gameState, land, tile)),
            waits: this.isHeldUp(tile),
            spots: [],
            press: () => this.pressTile(tile)
        }))
    })

    // The player's own manager waits for nobody.
    private isHeldUp(tile: TileId): boolean {
        const { session } = this
        const { working, production } = session
        if (working === Phase.Movement) return false
        const managed = production.jobs.some((job) => isJob(job, 'manager') && job.tile === tile)
        return !managed && session.aheadOn([tile]).length > 0
    }

    private capitalized(words: string): string {
        return words[0].toUpperCase() + words.slice(1)
    }

    private busyTiles(): TileId[] {
        const { working, production, movement, construction, drought, flood } = this.session
        if (drought.open) return drought.tiles
        if (flood.open) return flood.tiles
        if (working === Phase.Production) return production.jobs.map(({ tile }) => tile)
        if (working === Phase.Movement) return movement.movers.map(({ place }) => tileOf(place))
        return working === Phase.Building ? construction.tiles : []
    }

    spots: Spot[] = $derived.by(() => {
        const { construction, production } = this.session
        const { leaving, launching } = production
        const asked = [leaving, launching, construction.banks].some(({ length }) => length > 0)
        return this.marks.flatMap(({ spots }) => (spots.length > 1 || asked ? spots : []))
    })

    lines: { spot: Spot; work: LineWork }[] = $derived.by(() => {
        const { construction } = this.session
        return construction.lines.map((work) => {
            const [{ good, count }] = work.cost
            const spot: Spot = {
                key: `${work.kind} ${this.lineId(work)}`,
                tile: tileOf(work.place),
                place: work.place,
                at: this.lineSpot(work),
                words: this.lineWords(work),
                good,
                count,
                waits: construction.contested(work) !== undefined,
                press: () => void construction.layLine(work)
            }
            return { spot, work }
        })
    })

    private lineWords(work: LineWork): string {
        const { gameState, land } = this.session
        const from = tileOf(work.place)
        const [other] = this.tilesOf(work).filter((tile) => tile !== from)
        const verb = LINE_WORDS[work.kind]
        if (other === undefined) return `${verb} ${atTile(gameState, land, from)}`
        return `${verb} to ${tileWords(gameState, land, other, from)}`
    }

    private lineSpot(work: LineWork): Point {
        const center = tileCenter(tileOf(work.place))
        if (work.kind === WorkKind.Bridge) return bridgeSpan(this.session.land, work.site.id).middle
        return 'edge' in work ? edgeMiddle(work.edge) : toward(crossing(work.lane), center, -0.1)
    }

    readonly closeUp = new Kept<{ readonly tile: TileId }>(() => this.session.decision)

    // The tile of the last press on the map, which the player has under the finger already.
    touched: TileId | undefined
    // How often a tile was chosen beside the map, where the player may not know where it lies.
    sought: number = $state(0)

    seek() {
        this.touched = undefined
        this.sought += 1
    }

    pressed(point: Point, tileOnScreen: number, by: keyof typeof PRECISE) {
        const precise = tileOnScreen >= PRECISE[by]
        const tile = this.tileAt(point)
        this.touched = tile
        const line = this.spotNear(
            this.lines.map(({ spot }) => spot),
            point
        )
        if (line) return line.press()
        const spot = precise ? this.spotNear(this.spots, point) : undefined
        if (spot) {
            this.touched = spot.tile
            return spot.press()
        }
        const piece = precise ? this.pieceAt(point) : undefined
        if (piece) {
            this.touched = tileOf(piece.place)
            return this.pressPiece(piece)
        }
        if (tile === undefined || this.choosesBank(tile, point)) return
        const mark = this.marks.find((candidate) => candidate.tile === tile)
        if (!mark || mark.spots.length === 0) return this.pressTile(tile)
        if (mark.spots.length === 1) return mark.spots[0].press()
        if (!precise) {
            this.closeUp.keep({ tile })
            return
        }
        this.closestIn(mark, tile, point)?.press()
    }

    // Under a plane in the air a press says on which bank its goods fall. It never puts it away.
    private choosesBank(tile: TileId, point: Point): boolean {
        const { cargo, movement, land } = this.session
        if (!movement.isFlying || !movement.isLaden || !cargo.hand) return false
        if (tileOf(cargo.hand.place) !== tile) return false
        const bank = placeAt(anatomyOf(land, tile), point)
        if (bank !== undefined && bank !== cargo.ground && cargo.banks.includes(bank)) {
            cargo.standOn(bank)
        }
        return true
    }

    private pressPiece(piece: Transporter) {
        const { drought, cargo } = this.session
        if (drought.boats.includes(piece)) drought.toggle(piece)
        else cargo.toggle(piece)
    }

    // A press on a tile looks at it, and takes nothing in hand: the next press may be on another
    // tile, and must not send a piece there that the player did not choose.
    pressTile(tile: TileId) {
        const { session } = this
        const { cargo, drought } = session
        const isHeld = cargo.hand !== undefined && tileOf(cargo.hand.place) === tile
        if (isHeld) return cargo.putAway()
        const boats = drought.boats.filter(({ place }) => tileOf(place) === tile)
        if (boats.length === 1) return drought.toggle(boats[0])
        session.lookAt(session.focus === tile && session.canLookAway ? undefined : tile)
    }

    private closestIn({ spots }: Mark, tile: TileId, point: Point): Spot | undefined {
        const place = placeAt(anatomyOf(this.session.land, tile), point)
        const onThePlace = spots.filter((spot) => spot.place === place)
        return this.closest(onThePlace.length > 0 ? onThePlace : spots, point)
    }

    private pieceAt(point: Point): Transporter | undefined {
        const { me, acting, cargo, movement } = this.session
        if (!acting || !me) return undefined
        const flying = movement.isFlying ? cargo.hand : undefined
        const closest = this.closest(
            this.arrangement.standing.filter(
                (stand) =>
                    stand.transporters[0].playerId === me.playerId &&
                    stand.transporters[0].id !== flying?.id &&
                    this.isPressed(stand, point)
            ),
            point
        )
        if (!closest) return undefined
        const { transporters } = closest
        return transporters.find(({ id }) => id === cargo.hand?.id) ?? transporters[0]
    }

    private tileAt(point: Point): TileId | undefined {
        const corners = hexCorners()
        return this.session.land.tiles.find(({ id }) => {
            const center = tileCenter(id)
            return isInside(
                point,
                corners.map((corner) => add(center, corner))
            )
        })?.id
    }

    private closest<T extends { readonly at: Point }>(
        things: readonly T[],
        point: Point
    ): T | undefined {
        return things.toSorted((a, b) => distance(a.at, point) - distance(b.at, point))[0]
    }

    private spotNear(spots: readonly Spot[], point: Point): Spot | undefined {
        const closest = this.closest(spots, point)
        return closest && distance(closest.at, point) < SPOT_REACH ? closest : undefined
    }

    private isPressed({ transporters, at, scale }: Standing, point: Point): boolean {
        const { width, height } = standLayout(transporters[0], transporters.length)
        return (
            Math.abs(point.x - at.x) < Math.max(PIECE_REACH, width / 2) * scale &&
            Math.abs(point.y - at.y) < Math.max(PIECE_REACH, height / 2) * scale
        )
    }

    private tilesOf(work: LineWork): TileId[] {
        if ('edge' in work) return edgeSides(work.edge).map(({ tile }) => tile)
        if (work.kind === WorkKind.Bridge) return []
        return this.session.land.stretch(work.lane.id).map(tileOf)
    }

    private lineId(work: LineWork): string {
        if (work.kind === WorkKind.Bridge) return work.site.id
        return 'edge' in work ? work.edge : work.lane.id
    }

    private marksOf(spots: readonly Spot[]): Mark[] {
        const byTile = new Map<TileId, Spot[]>()
        for (const spot of spots) byTile.set(spot.tile, [...(byTile.get(spot.tile) ?? []), spot])
        return [...byTile].map(([tile, own]) => {
            const costs = own.flatMap(({ cost }) => cost ?? [])
            return {
                tile,
                words: own[0].words,
                spots: own,
                press: own[0].press,
                waits: own.every(({ waits }) => waits === true),
                ...(costs.length > 0 ? { cost: Math.min(...costs) } : {})
            }
        })
    }
}
