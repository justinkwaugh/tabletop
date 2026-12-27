<script lang="ts">
    import {
        BUILDINGS,
        BuildingType,
        buildingSquares,
        squareKey,
        type Building,
        type Offset,
        type Square
    } from '@tabletop/antiquity'
    import { layOutCities } from '$lib/city/cityRows.js'
    import { SQUARE, pieceSize } from '$lib/city/pieceShape.js'
    import type { Aim } from '$lib/city/placing.js'
    import { placedBuildings } from '$lib/city/rearranging.js'
    import { manSpot } from '$lib/city/manSpot.js'
    import { graveArt, groundArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import { cityName } from '$lib/words/cityNames.js'
    import { counted } from '$lib/words/goodWords.js'
    import BuildingPiece from './BuildingPiece.svelte'
    import PlaceKeys, { type PlaceActions } from './PlaceKeys.svelte'

    let { width, height, only }: { width: number; height: number; only?: string } = $props()

    const session = getGameSession()
    const { city, burden } = session

    const host = $derived(session.host)
    const mine = $derived(host.playerId === session.me?.playerId)
    const estate = $derived(host.cities)
    const plots = $derived(
        estate.cities
            .map((plot, index) => ({ ...plot, name: cityName(index) }))
            .filter(({ id }) => only === undefined || id === only)
    )
    const headed = $derived(only === undefined && plots.length > 1)
    const layout = $derived(
        layOutCities(
            plots.map(({ size }) => size),
            {
                width: width - 8,
                height: height - 8,
                gap: 20,
                heading: headed ? 24 : 0,
                largestSquare: 88
            }
        )
    )
    const scale = $derived(layout.square / SQUARE)

    const draft = $derived(mine ? city.draft : undefined)
    const buildings = $derived(draft ? placedBuildings(estate, draft) : estate.buildings)
    const graves = $derived(draft ? draft.graves : estate.graves)
    const holding = $derived(mine && city.inHand !== undefined)
    const rearranging = $derived(draft !== undefined)
    const burying = $derived(mine && burden.burying)

    const chosenGraves = $derived(burying ? [...burden.forced, ...burden.chosen] : [])
    const openSquares = $derived(burying ? burden.open : [])
    const buryingOnBuildings = $derived(burying && burden.forced.length > 0)
    const farCorners = $derived(mine ? city.farCorners : [])

    const held = $derived.by(() => {
        if (!mine) return undefined
        if (rearranging) {
            return city.lifted && city.liftedGhost
                ? {
                      type: city.lifted.type,
                      house: city.lifted.house,
                      saint: city.lifted.saint,
                      size: city.lifted.size,
                      placement: city.liftedGhost,
                      laid: false
                  }
                : undefined
        }
        const { inHand, spot, ghost } = city
        const shown = spot ?? ghost
        if (inHand === undefined || !shown) return undefined
        const { tool } = session
        const house = tool?.kind === 'building' ? tool.house : undefined
        return {
            type: inHand,
            house,
            saint: city.saint,
            size: shown.size,
            placement: shown.placement,
            laid: spot !== undefined
        }
    })

    let board: SVGSVGElement | undefined = $state()

    function aimAt(event: PointerEvent | MouseEvent): Aim | undefined {
        if (!board) return undefined
        const box = board.getBoundingClientRect()
        const [px, py] = [event.clientX - box.left, event.clientY - box.top]
        for (const [index, { id, size }] of plots.entries()) {
            const spot = layout.spots[index]
            const [x, y] = [(px - spot.x) / layout.square, (py - spot.y) / layout.square]
            const near = 0.5
            if (x < -near || y < -near || x > size + near || y > size + near) continue
            const inside = (value: number) => Math.min(size - 0.01, Math.max(0, value))
            return { cityId: id, x: inside(x), y: inside(y) }
        }
        return undefined
    }

    type Hold = { from: Aim; does: 'press' | 'carry' | 'draw'; on: 'piece' | 'board'; grip: Offset }
    let hold: Hold | undefined

    function press(event: PointerEvent) {
        if (event.button !== 0) return
        hold = undefined
        const from = aimAt(event)
        if (!from) return
        const pivot = holding || rearranging ? city.laidPivot : undefined
        const on = pivot && city.laidOn(from) ? 'piece' : 'board'
        const grip =
            on === 'piece' && pivot ? { x: from.x - pivot.x, y: from.y - pivot.y } : { x: 0, y: 0 }
        hold = { from, does: 'press', on, grip }
        if (!holding && !rearranging) return
        if (on === 'board') city.point(from)
        if (event.currentTarget instanceof Element) {
            event.currentTarget.setPointerCapture(event.pointerId)
        }
    }

    const SLACK = 0.3

    function move(event: PointerEvent) {
        if (!holding && !rearranging) return
        const aim = aimAt(event)
        if (hold && aim) {
            const { from, on, does } = hold
            const strayed =
                aim.cityId !== from.cityId || Math.hypot(aim.x - from.x, aim.y - from.y) > SLACK
            if (does === 'press' && strayed) startCarrying(hold)
            if (hold.does === 'carry' && holding && on === 'piece') {
                city.drag({ ...aim, x: aim.x - hold.grip.x, y: aim.y - hold.grip.y })
                return
            }
        }
        city.point(aim)
    }

    function startCarrying(held: Hold) {
        if (rearranging) {
            const standing = city.lifted ? undefined : city.standingAt(held.from)
            if (!standing) return
            city.lift(standing)
            held.does = 'carry'
        } else if (held.on === 'piece') {
            held.does = 'carry'
        } else if (city.laysOut && (!city.corner || city.spot)) {
            city.layAt(held.from)
            held.does = 'draw'
        }
    }

    function release(event: PointerEvent) {
        const aim = aimAt(event)
        const held = hold
        hold = undefined
        if (!held || !aim) return
        const { does, on } = held
        if (on === 'piece' && does === 'press') city.turn()
        else if (holding) {
            const lays = on === 'board' && (does !== 'draw' || city.ghost !== undefined)
            if (lays) city.layAt(aim)
        } else if (rearranging) city.putAt(aim)
        else if (burying) burden.pressSquare(squareOf(aim))
        if (event.pointerType !== 'mouse') city.point(undefined)
    }

    const KEY = 40
    const APART = 8
    const keys: (PlaceActions & { at: Offset }) | undefined = $derived.by(() => {
        if (!mine || session.busy) return undefined
        if (burying) {
            const last = burden.chosen.at(-1)
            if (!last || burden.chosen.length !== burden.toChoose) return undefined
            const at = keysBy(last, { width: 1, height: 1 })
            const label = `Dig ${counted(burden.due, 'grave')}`
            return at && { at, accept: { label, onclick: () => void burden.bury() } }
        }
        if (city.looked && city.mayRaze(city.looked)) {
            const at = crossingOf(city.looked)
            return at && { at, raze: () => void city.raze() }
        }
        const { laid, laidPivot, canTurnLaid, canBuild } = city
        if (!laid || !laidPivot || (!canTurnLaid && !canBuild)) return undefined
        const size = pieceSize({ ...laid, turn: laid.placement.turn })
        const at = keysBy(laid.placement, size, laidPivot)
        if (!at) return undefined
        return {
            at,
            ...(canTurnLaid ? { turn: () => city.turn() } : {}),
            ...(canBuild ? { accept: { label: 'Build it', onclick: () => void city.build() } } : {})
        }
    })

    function keysBy(
        { cityId, x, y }: Square,
        { width: across, height: down }: { width: number; height: number },
        pivot: Offset = { x: x + across / 2, y: y + down / 2 }
    ): Offset | undefined {
        const { square, spots } = layout
        const spot = spots[plots.findIndex(({ id }) => id === cityId)]
        if (!spot) return undefined
        const reach = Math.max(across, down) / 2
        const above = spot.y + Math.min(y, pivot.y - reach) * square - APART - KEY / 2
        const below = spot.y + Math.max(y + down, pivot.y + reach) * square + APART + KEY / 2
        const spare = Math.max(0, (height - layout.height) / 2)
        const middle = spot.x + pivot.x * square
        const side = KEY + 6
        return {
            x: Math.min(layout.width - side, Math.max(side, middle)),
            y: above - KEY / 2 >= -spare ? above : below
        }
    }

    // Where a cathedral's arms meet. The key to raze it has room there whichever way it lies, and
    // hides nothing else that can be pressed.
    function crossingOf(cathedral: Building): Offset | undefined {
        const squares = buildingSquares(cathedral)
        const middle = squares.find(
            ({ x, y }) => squares.filter((one) => Math.hypot(one.x - x, one.y - y) === 1).length > 3
        )
        const spot = layout.spots[plots.findIndex(({ id }) => id === cathedral.cityId)]
        if (!middle || !spot) return undefined
        const { square } = layout
        return { x: spot.x + (middle.x + 0.5) * square, y: spot.y + (middle.y + 0.5) * square }
    }

    function squareOf({ cityId, x, y }: Aim): Square {
        return { cityId, x: Math.floor(x), y: Math.floor(y) }
    }

    function leave() {
        if (!hold) city.point(undefined)
    }

    function at({ x, y }: { x: number; y: number }): string {
        return `translate(${x * SQUARE} ${y * SQUARE})`
    }

    function inCity<T extends { cityId: string }>(cityId: string, things: readonly T[]): T[] {
        return things.filter((thing) => thing.cityId === cityId)
    }

    function takesMan(building: Building): boolean {
        return BUILDINGS[building.type].takesMan && estate.isSound(building)
    }

    function onKey(event: KeyboardEvent, act: () => void) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        act()
    }

    const looked = $derived(city.looked?.id)
</script>

{#snippet manPress(label: string, act: () => void)}
    <rect
        class="press"
        x="-42"
        y="-42"
        width="84"
        height="84"
        role="button"
        tabindex="0"
        aria-label={label}
        onclick={act}
        onkeydown={(event) => onKey(event, act)}
    ></rect>
{/snippet}

<svg
    bind:this={board}
    class="cities"
    class:holding
    class:laying={holding || rearranging}
    class:burying
    width={layout.width + 8}
    height={layout.height + 8}
    viewBox="-4 -4 {layout.width + 8} {layout.height + 8}"
    role="group"
    aria-label={mine ? 'Your cities' : `The cities of ${session.getPlayerName(host.playerId)}`}
    onpointerdown={press}
    onpointermove={move}
    onpointerup={release}
    onpointercancel={() => {
        hold = undefined
        city.point(undefined)
    }}
    onpointerleave={leave}
>
    <defs>
        <pattern id="aq-ground" width="360" height="360" patternUnits="userSpaceOnUse">
            <image href={groundArt} width="360" height="360"></image>
        </pattern>
    </defs>
    {#each plots as { id, size, name }, index (id)}
        {@const spot = layout.spots[index]}
        {#if headed}
            <text class="name" x={spot.x + 1} y={spot.y - 7}>{name}</text>
        {/if}
        <g transform="translate({spot.x} {spot.y}) scale({scale})">
            <rect class="ground" width={size * SQUARE} height={size * SQUARE}></rect>
            <path
                class="lines"
                d={Array.from({ length: size - 1 }, (_unused, line) => {
                    const place = (line + 1) * SQUARE
                    return `M${place} 0V${size * SQUARE}M0 ${place}H${size * SQUARE}`
                }).join('')}
            ></path>
            {#each inCity(id, farCorners) as square (squareKey(square))}
                <rect class="open" x="4" y="4" width="92" height="92" transform={at(square)}></rect>
            {/each}
            {#each inCity(id, buildings) as building (building.id)}
                {@const working = estate.isSound(building)}
                <g
                    transform={at(building)}
                    class="building"
                    class:looked={looked === building.id}
                    class:lost={!working}
                >
                    <BuildingPiece
                        type={building.type}
                        turn={building.turn}
                        size={building.size}
                        house={building.house}
                        saint={building.saint}
                        look={looked === building.id ? 'held' : 'standing'}
                    />
                </g>
            {/each}
            {#if !holding && !burying && !rearranging}
                {#each inCity(id, buildings) as building (building.id)}
                    {#each buildingSquares(building) as square, part (part)}
                        <rect
                            class="press"
                            width="100"
                            height="100"
                            transform={at(square)}
                            role="button"
                            tabindex={part === 0 ? 0 : -1}
                            aria-label={BUILDING_WORDS[building.type].short}
                            onclick={() => city.look(building)}
                            onkeydown={(event) => onKey(event, () => city.look(building))}
                        ></rect>
                    {/each}
                {/each}
            {/if}
            {#each inCity(id, buildings) as building (building.id)}
                {#if takesMan(building) && !rearranging}
                    {@const spotOnPiece = manSpot(building)}
                    {@const place = {
                        x: building.x + spotOnPiece.x,
                        y: building.y + spotOnPiece.y
                    }}
                    {#if building.manned}
                        <g transform={at(place)} class="man">
                            <path class="cube-under" d="M-25 -14-14 -25H25V14L14 25H-25Z"></path>
                            <path
                                fill={session.colorOf(host.playerId)}
                                d="M-23 -13-13 -23H23V13L13 23H-23Z"
                            ></path>
                            <path class="cube-top" d="M-23 -13-13 -23H23L13 -13Z"></path>
                            <path class="cube-side" d="M13 -13 23 -23V13L13 23Z"></path>
                            {#if mine && !holding && city.canRecall(building)}
                                {@render manPress(
                                    `Take the man off the ${BUILDING_WORDS[building.type].short}`,
                                    () => city.recallMan(building)
                                )}
                            {/if}
                        </g>
                    {:else if burying || estate.isWorking(building)}
                        <!-- A faculty the University works needs no man of its own. -->
                    {:else}
                        <g
                            transform={at(place)}
                            class="slot"
                            class:ready={mine && city.canMan && !holding}
                        >
                            <rect class="slot-mark" x="-20" y="-20" width="40" height="40" rx="3"
                            ></rect>
                            {#if mine && city.canMan && !holding}
                                {@render manPress(
                                    `Send a man to the ${BUILDING_WORDS[building.type].short}`,
                                    () => city.sendMan(building)
                                )}
                            {/if}
                        </g>
                    {/if}
                {/if}
            {/each}
            {#each inCity(id, graves) as grave (squareKey(grave))}
                {@const clearable = mine && city.clearable > 0 && !holding && !rearranging}
                <g transform={at(grave)}>
                    <image href={graveArt} x="4" y="4" width="92" height="92"></image>
                    <rect class="grave-edge" x="4" y="4" width="92" height="92"></rect>
                    {#if clearable}
                        <rect
                            class="press clear"
                            x="3"
                            y="3"
                            width="94"
                            height="94"
                            role="button"
                            tabindex="0"
                            aria-label="Clear this grave"
                            onclick={() => city.clearGraves([{ ...grave }])}
                            onkeydown={(event) =>
                                onKey(event, () => city.clearGraves([{ ...grave }]))}
                        ></rect>
                    {/if}
                </g>
            {/each}
            {#if buryingOnBuildings}
                {#each inCity(id, buildings) as building (building.id)}
                    {#if building.type === BuildingType.House}
                        <rect class="closed" width="100" height="100" transform={at(building)}
                        ></rect>
                    {/if}
                {/each}
            {/if}
            {#each inCity(id, openSquares) as square (squareKey(square))}
                {#if buryingOnBuildings}
                    <rect class="over" x="7" y="7" width="86" height="86" transform={at(square)}
                    ></rect>
                {:else}
                    <rect class="open" x="4" y="4" width="92" height="92" transform={at(square)}
                    ></rect>
                {/if}
            {/each}
            {#each inCity(id, chosenGraves) as grave (squareKey(grave))}
                <g transform={at(grave)}>
                    <image href={graveArt} x="4" y="4" width="92" height="92"></image>
                    <rect class="new-grave" x="5" y="5" width="90" height="90"></rect>
                </g>
            {/each}
            {#if mine && city.corner?.cityId === id && !city.spot}
                <rect class="corner" x="6" y="6" width="88" height="88" transform={at(city.corner)}
                ></rect>
            {/if}
            {#if held && held.placement.cityId === id}
                <g transform={at(held.placement)} class="held" class:laid={held.laid}>
                    <BuildingPiece
                        type={held.type}
                        turn={held.placement.turn}
                        size={held.size}
                        house={held.house}
                        saint={held.saint}
                        look="held"
                    />
                </g>
            {/if}
            <rect class="wall" width={size * SQUARE} height={size * SQUARE}></rect>
        </g>
    {/each}
    {#if keys}
        <g transform="translate({keys.at.x} {keys.at.y})">
            <PlaceKeys turn={keys.turn} accept={keys.accept} raze={keys.raze} />
        </g>
    {/if}
</svg>

<style>
    .cities {
        display: block;
        overflow: visible;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }

    .name {
        font-family: var(--aq-display);
        font-size: 17px;
        font-variation-settings: 'opsz' 13;
        fill: var(--aq-on-table);
    }

    .ground {
        fill: url(#aq-ground);
    }

    .lines {
        fill: none;
        stroke: #8b7443;
        stroke-width: 1.6;
    }

    .wall {
        fill: none;
        stroke: #17120d;
        stroke-width: 7;
        pointer-events: none;
    }

    .holding,
    .burying {
        cursor: pointer;
    }

    .laying {
        touch-action: none;
    }

    .press {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .press:focus-visible {
        stroke: var(--aq-paper-bright);
        stroke-width: 6;
    }

    .open {
        fill: rgb(253 247 228);
        fill-opacity: 0.55;
        stroke: var(--aq-ink);
        stroke-width: 3;
    }

    .over {
        fill: none;
        stroke: var(--aq-paper-bright);
        stroke-width: 6;
    }

    .closed {
        fill: #17120d;
        fill-opacity: 0.6;
    }

    .corner {
        fill: var(--aq-paper-bright);
        stroke: var(--aq-ink);
        stroke-width: 6;
    }

    .lost {
        opacity: 0.72;
    }

    .building,
    .man > path,
    .held {
        pointer-events: none;
    }

    .laid {
        pointer-events: auto;
        touch-action: none;
        cursor: grab;
    }

    .cube-under {
        fill: #17120d;
    }

    .cube-top {
        fill: #fff;
        opacity: 0.28;
    }

    .cube-side {
        fill: #000;
        opacity: 0.3;
    }

    .slot-mark {
        fill: rgb(253 247 228 / 0.6);
        stroke: var(--aq-ink);
        stroke-width: 3.5;
        stroke-dasharray: 8 6;
    }

    .ready .slot-mark {
        fill: var(--aq-paper-bright);
        stroke-dasharray: none;
    }

    .grave-edge {
        fill: none;
        stroke: var(--aq-ink);
        stroke-width: 3;
    }

    .clear {
        stroke: var(--aq-paper-bright);
        stroke-width: 6;
    }

    .new-grave {
        fill: none;
        stroke: var(--aq-rubric);
        stroke-width: 9;
    }
</style>
