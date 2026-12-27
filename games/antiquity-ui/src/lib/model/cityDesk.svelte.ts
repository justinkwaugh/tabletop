import {
    ActionType,
    Build,
    BuildingType,
    ClearGraves,
    FinishCities,
    ManBuilding,
    RazeCathedral,
    RecallMan,
    Rearrange,
    Saint,
    SAINTS,
    BUILDINGS,
    BUILDING_TYPES,
    buildingSquares,
    canAfford,
    choiceProblem,
    costOf,
    gravesToClear,
    housesToBuild,
    manProblem,
    recallProblem,
    mayBeFree,
    placedSquares,
    rearrangeProblem,
    sameSquare,
    shortfall,
    suggestedPayment,
    type BuildChoice,
    type BuildOrder,
    type Building,
    type Cost,
    type Good,
    type HydratedEstate,
    type Men,
    type Placement,
    type QuarterTurn,
    type Shortfall,
    type Square
} from '@tabletop/antiquity'
import {
    fittingPlaces,
    nearestPlace,
    pieceMiddle,
    placeAt,
    samePlacement,
    turnedPlace,
    type Aim,
    type PlacedPiece
} from '$lib/city/placing.js'
import {
    buildingsAside,
    liftBuilding,
    liftGrave,
    movesOf,
    placedBuildings,
    putBuilding,
    putGrave,
    squaresAround,
    startRearranging,
    type RearrangeDraft
} from '$lib/city/rearranging.js'
import { differentTurns, type PieceKind } from '$lib/city/pieceShape.js'
import { storageBetween, storageCorners } from '$lib/city/storageRoom.js'
import { forecast, type Forecast } from './forecast.js'
import { exchangeGood } from './payment.js'
import type { AntiquityGameSession } from './session.svelte.js'
import type { CitySpot } from './stagedSelection.js'

export type Offer = {
    building: BuildingType
    cost: Cost
    short: Shortfall
    problem?: string
    affordable: boolean
    left?: number
}

export type LaidPiece = PieceKind & { placement: Placement }

export type HouseOffer = {
    house: number
    cost: Cost
    short: Shortfall
    affordable: boolean
    free: boolean
}

export class CityDesk {
    constructor(private readonly session: AntiquityGameSession) {}

    estate: HydratedEstate | undefined = $derived.by(() => this.session.me?.cities)

    building: boolean = $derived.by(() => this.session.canAct(ActionType.Build))

    men: Men | undefined = $derived.by(() => {
        const { me, gameState } = this.session
        return me && gameState.men(me)
    })

    offers: Offer[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!me) return []
        const estate = me.cities
        return BUILDING_TYPES.filter(
            (type) => type !== BuildingType.House && estate.mayStillBuild(type)
        ).map((building) => {
            const cost = costOf(estate, { building })
            const left = gameState.supplyFor(me, building)
            const problem = this.offerProblem(building)
            return {
                building,
                cost,
                short: shortfall(cost, estate.goods),
                affordable: canAfford(cost, estate.goods),
                ...(problem === undefined ? {} : { problem }),
                ...(BUILDINGS[building].supply === undefined ? {} : { left })
            }
        })
    })

    private offerProblem(building: BuildingType): string | undefined {
        const { me, gameState } = this.session
        if (!me) return undefined
        const least = building === BuildingType.Storage ? { size: { width: 2, height: 1 } } : {}
        const saint = building === BuildingType.Cathedral ? { saint: Saint.Nicolo } : {}
        return choiceProblem(gameState, me, { building, ...least, ...saint }) && 'None left'
    }

    houses: HouseOffer[] = $derived.by(() => {
        const { me } = this.session
        if (!me) return []
        const estate = me.cities
        return housesToBuild(estate).map((house) => {
            const free = this.isFreeHouse(house)
            const cost = costOf(estate, {
                building: BuildingType.House,
                house,
                ...(free ? { free } : {})
            })
            return {
                house,
                cost,
                short: shortfall(cost, estate.goods),
                affordable: canAfford(cost, estate.goods),
                free
            }
        })
    })

    private isFreeHouse(house: number): true | false {
        const { me } = this.session
        return me !== undefined && mayBeFree(me.cities, me.plan?.freeHousesBelow ?? [], house)
    }

    private wanted: BuildChoice | undefined = $derived.by(() => {
        const { tool } = this.session
        if (tool?.kind !== 'building') return undefined
        const { building, house } = tool
        const size = this.session.chosen('citySpot')?.size
        const saint = this.session.chosen('saint')
        return {
            building,
            ...(house === undefined ? {} : { house }),
            ...(house !== undefined && this.isFreeHouse(house) ? { free: true } : {}),
            ...(size ? { size } : {}),
            ...(building === BuildingType.Cathedral && saint ? { saint } : {})
        }
    })

    inHand: BuildingType | undefined = $derived.by(() =>
        this.building ? this.wanted?.building : undefined
    )

    cost: Cost = $derived.by(() =>
        this.estate && this.wanted ? costOf(this.estate, this.wanted) : {}
    )

    short: Shortfall | undefined = $derived.by(() =>
        this.estate && this.wanted ? shortfall(this.cost, this.estate.goods) : undefined
    )

    payment: Good[] | undefined = $derived.by(() => {
        if (!this.estate || !this.wanted) return undefined
        return this.session.chosen('payment') ?? suggestedPayment(this.cost, this.estate.goods)
    })

    exchange(index: number) {
        if (!this.estate || !this.payment) return
        this.session.revise(
            'payment',
            exchangeGood(this.cost, this.estate.goods, this.payment, index)
        )
    }

    places: PlacedPiece[] = $derived.by(() => {
        if (!this.estate || this.inHand === undefined) return []
        if (this.inHand === BuildingType.Storage) return []
        return fittingPlaces(this.estate.emptySquares(), { type: this.inHand })
    })

    private heldTurn: QuarterTurn = $state(0)
    private pointed: Aim | undefined = $state.raw()

    spot: CitySpot | undefined = $derived.by(() =>
        this.inHand === undefined ? undefined : this.session.chosen('citySpot')
    )

    corner: Square | undefined = $derived.by(() =>
        this.inHand === BuildingType.Storage ? this.session.chosen('corner') : undefined
    )

    farCorners: Square[] = $derived.by(() => {
        const { me, gameState } = this.session
        if (!me || !this.corner || this.spot) return []
        const left = gameState.supplyFor(me, BuildingType.Storage)
        return storageCorners(me.cities, this.corner, left)
    })

    ghost: CitySpot | undefined = $derived.by(() => {
        const aim = this.pointed
        if (this.spot || !aim) return undefined
        if (this.inHand !== BuildingType.Storage) {
            const placement = placeAt(this.places, this.heldTurn, aim)
            return placement && { placement }
        }
        const square = squareUnder(aim)
        const { corner } = this
        if (!corner || !this.farCorners.some((far) => sameSquare(far, square))) return undefined
        return storageBetween(corner, square)
    })

    point(aim: Aim | undefined) {
        this.pointed = aim
    }

    pickUp(building: BuildingType, house?: number) {
        const { tool } = this.session
        this.heldTurn = 0
        this.pointed = undefined
        if (tool?.kind === 'building' && tool.building === building && tool.house === house) {
            this.session.choose('tool', undefined)
            return
        }
        this.session.browse(undefined)
        this.session.choose('tool', {
            kind: 'building',
            building,
            ...(house === undefined ? {} : { house })
        })
        this.session.goTo('cities')
        if (this.session.me) this.session.visit(this.session.me.playerId)
        this.faceRoom()
    }

    private faceRoom() {
        const { estate, laysOut, places, session } = this
        const roomy = laysOut
            ? (estate?.emptySquares() ?? []).map(({ cityId }) => cityId)
            : places.map(({ placement }) => placement.cityId)
        if (roomy.length > 0 && !roomy.includes(session.front)) session.showCity(roomy[0])
    }

    // A piece that can be turned, or is laid out square by square, lies there first until the
    // player has it right.
    private goesAtOnce: boolean = $derived.by(
        () =>
            this.inHand !== undefined &&
            differentTurns(this.inHand).length === 1 &&
            this.payment !== undefined
    )

    layAt(aim: Aim) {
        if (this.inHand === undefined) return
        if (this.inHand === BuildingType.Storage) {
            this.layStorage(squareUnder(aim))
            return
        }
        const turn = this.spot?.placement.turn ?? this.heldTurn
        const placement = placeAt(this.places, turn, aim)
        if (!placement) return
        if (this.goesAtOnce) void this.build({ placement })
        else this.session.choose('citySpot', { placement })
    }

    private layStorage(square: Square) {
        const { corner } = this
        if (corner && !this.spot) {
            if (sameSquare(corner, square)) {
                this.session.choose('corner', undefined)
                return
            }
            if (this.farCorners.some((far) => sameSquare(far, square))) {
                this.session.choose('citySpot', storageBetween(corner, square))
                return
            }
        }
        const free = this.estate?.emptySquares().some((empty) => sameSquare(empty, square))
        if (free) this.session.choose('corner', square)
    }

    laysOut: boolean = $derived.by(() => this.inHand === BuildingType.Storage)

    laid: LaidPiece | undefined = $derived.by(() => {
        const { inHand, spot, draft, estate, settledId } = this
        if (inHand !== undefined && spot) {
            const { placement, size } = spot
            return { type: inHand, placement, ...(size ? { size } : {}) }
        }
        if (!estate || !draft || settledId === undefined || this.lifted) return undefined
        const placement = draft.places[settledId]
        const { type, size } = estate.building(settledId)
        return placement && { type, placement, ...(size ? { size } : {}) }
    })

    // Only for the piece as the last turn left it: Undo can put another in its place.
    private pivot: { piece: LaidPiece; aim: Aim } | undefined = $state.raw()
    laidPivot: Aim | undefined = $derived.by(() => {
        const { laid, pivot } = this
        if (!laid) return undefined
        const { placement } = laid
        const isTurned =
            pivot?.piece.type === laid.type && samePlacement(pivot.piece.placement, placement)
        if (pivot && isTurned) return pivot.aim
        const middle = pieceMiddle(laid, placement.turn)
        return {
            cityId: placement.cityId,
            x: placement.x + middle.x,
            y: placement.y + middle.y
        }
    })

    laidOn(aim: Aim): boolean {
        if (!this.laid) return false
        const square = squareUnder(aim)
        return placedSquares(this.laid, this.laid.placement).some((covered) =>
            sameSquare(covered, square)
        )
    }

    drag(middle: Aim) {
        const { spot, estate } = this
        if (!spot || !estate) return
        const { placement, size } = spot
        const places = size
            ? fittingPlaces(estate.emptySquares(), { type: BuildingType.Storage, size })
            : this.places
        const moved = nearestPlace(places, placement.turn, middle)
        if (moved && !samePlacement(moved, placement)) {
            this.session.choose('citySpot', { ...spot, placement: moved })
        }
    }

    private turnedOver: Placement | undefined = $derived.by(() => {
        const { laid, laidPivot, draft, estate, settledId } = this
        if (!laid || !laidPivot || !estate || laid.type === BuildingType.Storage) return undefined
        if (this.spot) return turnedPlace(this.places, laid.placement, laidPivot)
        if (!draft || settledId === undefined) return undefined
        const around = squaresAround(estate, draft, settledId)
        return (
            turnedPlace(fittingPlaces(around, laid), laid.placement, laidPivot) ??
            turnedPlace(fittingPlaces(estate.allSquares(), laid), laid.placement, laidPivot)
        )
    })
    canTurnLaid: boolean = $derived.by(() => this.turnedOver !== undefined)

    turn() {
        const { laid, laidPivot, turnedOver, draft, estate, settledId } = this
        if (laid) {
            if (!turnedOver || !laidPivot) return
            this.pivot = { piece: { ...laid, placement: turnedOver }, aim: laidPivot }
            if (this.spot) this.session.choose('citySpot', { placement: turnedOver })
            else if (draft && estate && settledId !== undefined) {
                this.setDraft(putBuilding(estate, draft, settledId, turnedOver))
            }
            return
        }
        const places = this.lifted ? this.liftedPlaces : this.places
        const turns = [...new Set(places.map(({ placement }) => placement.turn))].toSorted()
        this.heldTurn = turns.find((turn) => turn > this.heldTurn) ?? turns[0] ?? 0
    }

    choosesSaint: boolean = $derived.by(() => this.inHand === BuildingType.Cathedral)

    chooseSaint(saint: Saint) {
        this.session.revise('saint', saint)
    }

    saint: Saint | undefined = $derived.by(() => this.session.chosen('saint'))
    saints: readonly Saint[] = SAINTS

    private orderAt(spot: CitySpot): BuildOrder | undefined {
        const { wanted, payment } = this
        if (!this.building || !wanted || !payment) return undefined
        if (wanted.building === BuildingType.Cathedral && !wanted.saint) return undefined
        return { ...wanted, placement: { ...spot.placement }, payment: [...payment] }
    }

    canBuild: boolean = $derived.by(
        () => this.spot !== undefined && this.orderAt(this.spot) !== undefined
    )

    async build(spot: CitySpot | undefined = this.spot) {
        const order = spot && this.orderAt(spot)
        if (!order || this.session.busy) return
        await this.session.submit(this.session.createPlayerAction(Build, { order }))
    }

    // Buildings of different players share their ids, so nothing but the building itself tells
    // whose it is.
    private isMine(building: Building): boolean {
        return this.estate?.buildings.includes(building) ?? false
    }

    needsMan(building: Building): boolean {
        const { me, gameState } = this.session
        return (
            me !== undefined &&
            this.isMine(building) &&
            manProblem(gameState, me, building) === undefined
        )
    }

    canMan: boolean = $derived.by(() => this.session.canAct(ActionType.ManBuilding))
    hasWork: boolean = $derived.by(
        () =>
            this.canMan &&
            (this.session.me?.cities.buildings.some((building) => this.needsMan(building)) ?? false)
    )

    async sendMan(building: Building) {
        if (!this.canMan || !this.needsMan(building)) return
        await this.session.submit(
            this.session.createPlayerAction(ManBuilding, { buildingId: building.id })
        )
        if (building.type === BuildingType.Theology) this.faceRazing()
    }

    // A man is sent to the Faculty of Theology for one thing only, so the cathedral comes to the
    // front with the key to raze it.
    private faceRazing() {
        const { estate, session } = this
        const cathedral = estate?.ofType(BuildingType.Cathedral)[0]
        if (!this.canRaze || !cathedral) return
        session.browse(undefined)
        session.showCity(cathedral.cityId)
        session.suggest('tool', { kind: 'look', buildingId: cathedral.id })
    }

    canRecall(building: Building): boolean {
        const { me, gameState } = this.session
        return (
            me !== undefined &&
            this.isMine(building) &&
            this.session.canAct(ActionType.RecallMan) &&
            recallProblem(gameState, me, building) === undefined
        )
    }

    hasMenToRecall: boolean = $derived.by(
        () =>
            this.session.me?.cities.buildings.some((building) => this.canRecall(building)) ?? false
    )

    async recallMan(building: Building) {
        if (!this.canRecall(building)) return
        await this.session.submit(
            this.session.createPlayerAction(RecallMan, { buildingId: building.id })
        )
    }

    looked: Building | undefined = $derived.by(() => {
        const { tool, host } = this.session
        if (tool?.kind !== 'look') return undefined
        return host.cities.buildings.find(({ id }) => id === tool.buildingId)
    })

    look(building: Building) {
        const { tool } = this.session
        const again = tool?.kind === 'look' && tool.buildingId === building.id
        this.session.choose('tool', again ? undefined : { kind: 'look', buildingId: building.id })
    }

    clearable: number = $derived.by(() =>
        this.session.canAct(ActionType.ClearGraves) ? gravesToClear(this.session.me?.plan) : 0
    )

    async clearGraves(squares: Square[]) {
        if (squares.length === 0 || squares.length > this.clearable) return
        await this.session.submit(this.session.createPlayerAction(ClearGraves, { squares }))
    }

    canRaze: boolean = $derived.by(() => this.session.canAct(ActionType.RazeCathedral))

    mayRaze(building: Building): boolean {
        return this.canRaze && this.isMine(building) && building.type === BuildingType.Cathedral
    }

    async raze() {
        if (!this.canRaze) return
        await this.session.submit(this.session.createPlayerAction(RazeCathedral, {}))
    }

    canRearrange: boolean = $derived.by(() => this.session.canAct(ActionType.Rearrange))

    draft: RearrangeDraft | undefined = $derived.by(() => {
        const { tool } = this.session
        if (tool?.kind !== 'rearrange' || !this.estate) return undefined
        return this.session.chosen('rearranging') ?? startRearranging(this.estate)
    })

    aside: Building[] = $derived.by(() =>
        this.draft && this.estate ? buildingsAside(this.estate, this.draft) : []
    )

    private moving: string | undefined = $state()
    lifted: Building | undefined = $derived.by(() =>
        this.draft ? this.aside.find(({ id }) => id === this.moving) : undefined
    )
    private settled: string | undefined = $state()
    private settledId: string | undefined = $derived.by(() =>
        this.session.chosen('rearranging') ? this.settled : undefined
    )

    startRearranging() {
        this.moving = undefined
        this.settled = undefined
        this.session.choose('tool', { kind: 'rearrange' })
    }

    private setDraft(draft: RearrangeDraft) {
        this.session.choose('rearranging', draft)
    }

    lift(building: Building) {
        if (!this.draft || !this.estate) return
        this.heldTurn = this.draft.places[building.id]?.turn ?? building.turn
        if (this.draft.places[building.id]) {
            this.setDraft(liftBuilding(this.estate, this.draft, building.id))
        }
        this.moving = building.id
        this.settled = undefined
    }

    standingAt(aim: Aim): Building | undefined {
        const { draft, estate } = this
        if (!draft || !estate) return undefined
        const square = squareUnder(aim)
        return placedBuildings(estate, draft).find((building) =>
            buildingSquares(building).some((covered) => sameSquare(covered, square))
        )
    }

    putAt(aim: Aim) {
        const { draft, estate, lifted } = this
        if (!draft || !estate) return
        if (lifted) {
            const placement = this.liftedPlace(aim)
            if (!placement) return
            this.setDraft(putBuilding(estate, draft, lifted.id, placement))
            this.moving = undefined
            this.settled = lifted.id
            return
        }
        this.settled = undefined
        const square = squareUnder(aim)
        if (draft.graves.some((grave) => sameSquare(grave, square))) {
            this.setDraft(liftGrave(draft, square))
            return
        }
        const standing = this.standingAt(aim)
        if (standing) this.lift(standing)
        else this.setDraft(putGrave(draft, square))
    }

    private liftedPlaces: PlacedPiece[] = $derived.by(() => {
        if (!this.lifted || !this.estate) return []
        return fittingPlaces(this.estate.allSquares(), this.lifted)
    })

    private liftedPlace(aim: Aim): Placement | undefined {
        const { estate, draft, lifted, heldTurn } = this
        if (!estate || !draft || !lifted) return undefined
        const free = fittingPlaces(squaresAround(estate, draft, lifted.id), lifted)
        return placeAt(free, heldTurn, aim) ?? placeAt(this.liftedPlaces, heldTurn, aim)
    }

    liftedGhost: Placement | undefined = $derived.by(() =>
        this.lifted && this.pointed ? this.liftedPlace(this.pointed) : undefined
    )

    rearrangeProblem: string | undefined = $derived.by(() => {
        const { me } = this.session
        if (!me || !this.draft) return undefined
        if (this.aside.length > 0 || this.draft.gravesAside > 0) {
            return 'Everything beside the city must go back first'
        }
        const moves = movesOf(me.cities, this.draft)
        return rearrangeProblem(me, moves, this.draft.graves)
    })

    async commitRearranging() {
        const { me } = this.session
        if (!me || !this.draft || this.rearrangeProblem) return
        const moves = movesOf(me.cities, this.draft).map(({ buildingId, placement }) => ({
            buildingId,
            placement: { ...placement }
        }))
        const graves = this.draft.graves.map((grave) => ({ ...grave }))
        await this.session.submit(this.session.createPlayerAction(Rearrange, { moves, graves }))
    }

    forecast: Forecast | undefined = $derived.by(() => {
        const { me, gameState } = this.session
        return me && forecast(gameState, me)
    })

    canFinish: boolean = $derived.by(() => this.session.canAct(ActionType.FinishCities))

    async finish() {
        if (!this.canFinish) return
        await this.session.submit(this.session.createPlayerAction(FinishCities, {}))
    }
}

export function squareUnder({ cityId, x, y }: Aim): Square {
    return { cityId, x: Math.floor(x), y: Math.floor(y) }
}
