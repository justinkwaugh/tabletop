<script lang="ts">
    import { visualClientRect } from '@tabletop/frontend-components'
    import {
        ProducerKind,
        cityHexes,
        settledHexes,
        type HexId,
        type Producer
    } from '@tabletop/antiquity'
    import {
        GOOD_ART,
        GOOD_COLORS,
        cityArt,
        fisheryArt,
        riderArt,
        skullArt
    } from '$lib/images/art.js'
    import {
        HEX_HEIGHT,
        SIDE,
        borderLanes,
        boxOf,
        hexCenter,
        hexPath,
        hexesPath,
        landOutline
    } from '$lib/map/mapShape.js'
    import { Arrivals } from '$lib/animators/arrivals.svelte.js'
    import { getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import { SETTLEMENT_SHAPES } from '$lib/map/landShapes.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The part of the screen the map is seen in.
    let { room }: { room: HTMLElement | undefined } = $props()
    import { landYes } from '$lib/words/prompts.js'
    import MapGround from './MapGround.svelte'
    import PlaceKeys from './PlaceKeys.svelte'

    const session = getGameSession()
    const { land: desk } = session
    const id = $props.id()
    const flights = getGoodsFlights()
    const arrivals = new Arrivals(session)

    const countryside = $derived(session.gameState.countryside)
    const land = $derived(desk.land)
    const box = $derived(boxOf(land.map.hexes.keys(), 14))
    const mapStyle = $derived(session.preferences.values.mapStyle)

    type Stand = Pick<Producer, 'kind' | 'good' | 'hex' | 'second' | 'stock' | 'playerId'>

    const reaching = $derived(desk.working || desk.exploring || desk.polluting)
    const beyond = $derived(
        reaching
            ? hexesPath(
                  [...land.map.hexes.keys()].filter(
                      (hex) =>
                          !desk.myZone.has(hex) &&
                          land.cityAt.get(hex)?.playerId !== session.me?.playerId &&
                          land.innAt.get(hex)?.playerId !== session.me?.playerId
                  )
              )
            : ''
    )

    const LANE = 5
    const zones = $derived.by(() => {
        const mine = session.me?.playerId
        const shown = desk.shownZones
            .toSorted((a, b) => Number(b === mine) - Number(a === mine))
            .map((playerId) => ({
                playerId,
                hexes: [...(desk.zones.get(playerId) ?? []), ...settledHexes(countryside, playerId)]
            }))
        const lanes = borderLanes(shown.map(({ hexes }) => hexes))
        return shown.map(({ playerId, hexes }, index) => ({
            playerId,
            path: landOutline(hexes, lanes[index] * LANE)
        }))
    })

    const numbered = $derived(session.tool?.kind === 'producer' && desk.working)
    const covered = $derived(new Set(desk.covered))
    const siteHexes = $derived(
        desk.site
            ? new Set(
                  [...desk.site.stock, desk.site.hex, desk.site.second].filter(
                      (hex) => hex !== undefined
                  )
              )
            : new Set<HexId>()
    )
    const marks = $derived(
        [...desk.targets]
            .filter(([hex]) => !siteHexes.has(hex) && !covered.has(hex))
            .map(([hex, count]) => ({ hex, count }))
    )
    const pressable = $derived([...land.map.hexes.keys()].filter((hex) => desk.canPress(hex)))

    const inHand: Stand | undefined = $derived.by(() => {
        const { tool, me } = session
        const { site } = desk
        if (!site || !me || tool?.kind !== 'producer') return undefined
        return { kind: tool.producer, good: tool.good, playerId: me.playerId, ...site }
    })

    const builtCity = $derived(
        desk.placingFirst || session.tool?.kind === 'city' ? desk.covered[0] : undefined
    )
    const builtInn = $derived(session.tool?.kind === 'inn' ? desk.covered[0] : undefined)
    const cleaning = $derived(session.tool?.kind === 'clean' ? desk.covered : [])
    const exploring = $derived(desk.exploring ? desk.covered[0] : undefined)

    // A range gives one product for the whole game.
    const claimed = $derived(
        countryside.ranges.flatMap(({ range, good }) => {
            const place = [...land.map.hexes.keys()].find(
                (hex) =>
                    land.map.rangeOf(hex) === range && !land.isPolluted(hex) && land.isFree(hex)
            )
            return place === undefined ? [] : [{ range, good, place }]
        })
    )

    function manAt({ hex, second }: Pick<Stand, 'hex' | 'second'>) {
        const one = hexCenter(hex)
        if (second === undefined) return { x: one.x - SIDE * 0.3, y: one.y + SIDE * 0.28 }
        const two = hexCenter(second)
        return { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 }
    }

    function fisheryTurn(hex: HexId, second: HexId) {
        const [one, two] = [hexCenter(hex), hexCenter(second)]
        const x = (one.x + two.x) / 2
        const y = (one.y + two.y) / 2
        const angle = (Math.atan2(two.y - one.y, two.x - one.x) * 180) / Math.PI
        return { x, y, angle }
    }

    function point(event: PointerEvent, hex: HexId) {
        if (event.pointerType !== 'mouse') return
        const partners = desk.partnersOf(hex)
        if (partners.length === 0 || !board) {
            desk.point(hex)
            return
        }
        const { left, top, width } = visualClientRect(board)
        const scale = width / box.width
        const at = {
            x: (event.clientX - left) / scale + box.x,
            y: (event.clientY - top) / scale + box.y
        }
        const away = (next: HexId) => {
            const { x, y } = hexCenter(next)
            return Math.hypot(x - at.x, y - at.y)
        }
        desk.point(
            hex,
            partners.reduce((best, next) => (away(next) < away(best) ? next : best))
        )
    }

    const KEY = 40
    const APART = 10
    let board: SVGSVGElement | undefined = $state()
    const yes = $derived.by(() => {
        const { awaiting } = desk
        if (!awaiting || awaiting.length === 0 || !board || !room) return undefined
        const site = boxOf(awaiting)
        const drawn = visualClientRect(board)
        const view = visualClientRect(room)
        const scale = drawn.width / box.width
        const middle = drawn.left + (site.x + site.width / 2 - box.x) * scale
        const above = drawn.top + (site.y - box.y) * scale - APART - KEY
        const under = above < view.top + 4
        const reach = KEY / 2 + 6
        const inside = Math.min(view.right - reach, Math.max(view.left + reach, middle))
        return {
            x: site.x + site.width / 2,
            y: under ? site.y + site.height : site.y,
            shift: { x: inside - middle, y: (APART + KEY / 2) * (under ? 1 : -1) }
        }
    })

    function press(hex: HexId) {
        desk.pressHex(hex)
    }

    function onKey(event: KeyboardEvent, hex: HexId) {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        press(hex)
    }
</script>

{#snippet cube(x: number, y: number, playerId: string, label: number | undefined)}
    <g transform="translate({x} {y})" class="cube">
        <path class="cube-under" d="M-16.5 -9.5-9.5 -16.5H16.5V9.5L9.5 16.5H-16.5Z"></path>
        <path fill={session.colorOf(playerId)} d="M-15 -8.6-8.6 -15H15V8.6L8.6 15H-15Z"></path>
        <path class="cube-top" d="M-15 -8.6-8.6 -15H15L8.6 -8.6Z"></path>
        <path class="cube-side" d="M8.6 -8.6 15 -15V8.6L8.6 15Z"></path>
        {#if label !== undefined}
            <text x="-3.2" y="11" fill={session.inkOn(playerId)}>{label}</text>
        {/if}
    </g>
{/snippet}

{#snippet stand(producer: Stand, proposed: boolean)}
    {@const color = proposed ? 'var(--aq-paper-bright)' : session.colorOf(producer.playerId)}
    {@const outer = landOutline(producer.stock, 2.6)}
    {#each producer.stock as hex (hex)}
        {@const { x, y } = hexCenter(hex)}
        {@const manned = hex === producer.hex}
        <path d={hexPath(hex)} fill={GOOD_COLORS[producer.good]}></path>
        <image
            href={GOOD_ART[producer.good]}
            x={x - SIDE * (manned ? 0.36 : 0.62)}
            y={y - SIDE * (manned ? 0.78 : 0.62)}
            width={SIDE * (manned ? 1.08 : 1.24)}
            height={SIDE * (manned ? 1.08 : 1.24)}
        ></image>
    {/each}
    <path class="parts" d={hexesPath(producer.stock)}></path>
    {#if producer.kind === ProducerKind.Fishery && producer.second !== undefined}
        {@const { x, y, angle } = fisheryTurn(producer.hex, producer.second)}
        {@const shore = [producer.hex, producer.second]}
        {@const clip = `${id}-shore-${producer.hex.replace(',', '_')}${proposed ? '-new' : ''}`}
        <clipPath id={clip}><path d={hexesPath(shore)}></path></clipPath>
        <g clip-path="url(#{clip})">
            <image
                href={fisheryArt}
                x={x - SIDE * 2.06}
                y={y - SIDE * 1.19}
                width={SIDE * 4.12}
                height={SIDE * 2.38}
                transform="rotate({angle} {x} {y})"
            ></image>
        </g>
        <path class="belt-under" d={landOutline(shore, 2.6)}></path>
        <path class="belt" d={landOutline(shore, 2.6)} stroke={color}></path>
    {/if}
    <path class="belt-under" d={outer}></path>
    <path class="belt" d={outer} stroke={color}></path>
    {@const man = manAt(producer)}
    {@render cube(man.x, man.y, producer.playerId, producer.stock.length)}
{/snippet}

{#snippet pollution(hex: HexId)}
    {@const { x, y } = hexCenter(hex)}
    <path class="fouled" d={hexPath(hex)}></path>
    <image
        href={skullArt}
        x={x - SIDE * 0.62}
        y={y - SIDE * 0.62}
        width={SIDE * 1.24}
        height={SIDE * 1.24}
    ></image>
{/snippet}

{#snippet settlement(center: HexId, playerId: string, proposed: boolean)}
    {@const hexes = cityHexes(center)}
    {@const { x, y } = hexCenter(center)}
    {@const clip = `${id}-city-${center.replace(',', '_')}`}
    <clipPath id={clip}><path d={landOutline(hexes)}></path></clipPath>
    <path class="city-bed" d={landOutline(hexes)}></path>
    <image
        clip-path="url(#{clip})"
        href={cityArt(session.colors.getPlayerColor(playerId))}
        x={x - SIDE * 2.83}
        y={y - HEX_HEIGHT * 1.7}
        width={SIDE * 5.66}
        height={HEX_HEIGHT * 3.4}
        preserveAspectRatio="none"
    ></image>
    <path class="belt-under" d={landOutline(hexes, 1)}></path>
    <path
        class="wall"
        class:proposed
        d={landOutline(hexes, 4)}
        stroke={proposed ? 'var(--aq-paper-bright)' : session.colorOf(playerId)}
    ></path>
{/snippet}

{#snippet inn(hex: HexId, playerId: string, proposed: boolean)}
    {@const { x, y } = hexCenter(hex)}
    {#if proposed}<path class="chosen" d={hexPath(hex, 3)}></path>{/if}
    <g transform="translate({x} {y})">
        <path class="inn" fill={session.colorOf(playerId)} d={SETTLEMENT_SHAPES.inn.walls}></path>
        <path class="door" d={SETTLEMENT_SHAPES.inn.door}></path>
    </g>
{/snippet}

<svg
    bind:this={board}
    class="map"
    width={box.width}
    height={box.height}
    viewBox="{box.x} {box.y} {box.width} {box.height}"
    role="group"
    aria-label="The countryside"
    {@attach arrivals.attach}
    {@attach flights.mapNode(box)}
>
    <MapGround tiles={countryside.tiles} {land} style={mapStyle} />
    {#each claimed as { range, good, place } (range)}
        {@const { x, y } = hexCenter(place)}
        <rect
            class="claim"
            x={x - 15}
            y={y - 15}
            width="30"
            height="30"
            rx="4"
            fill={GOOD_COLORS[good]}
        ></rect>
        <image href={GOOD_ART[good]} x={x - 14} y={y - 14} width="28" height="28"></image>
    {/each}
    {#each countryside.counters as hex (hex)}
        {@const { x, y } = hexCenter(hex)}
        <g transform="translate({x} {y})">
            <rect class="counter" x="-19" y="-22" width="38" height="44"></rect>
            <image href={riderArt} x="-19" y="-19" width="38" height="38"></image>
        </g>
    {/each}
    {#if beyond}<path class="beyond" d={beyond}></path>{/if}
    {#each countryside.producers as producer (producer.id)}
        {@render stand(producer, false)}
    {/each}
    {#each countryside.cities as city (city.id)}
        {@render settlement(city.center, city.playerId, false)}
    {/each}
    {#each countryside.inns as { hex, playerId } (hex)}
        {@render inn(hex, playerId, false)}
    {/each}
    {#if arrivals.shown}
        {@const { producers, cities, inns, polluted } = arrivals.shown}
        <g {@attach arrivals.layerNode}>
            {#each polluted as hex (hex)}{@render pollution(hex)}{/each}
            {#each producers as producer (producer.id)}{@render stand(producer, false)}{/each}
            {#each cities as city (city.id)}
                {@render settlement(city.center, city.playerId, false)}
            {/each}
            {#each inns as { hex, playerId } (hex)}{@render inn(hex, playerId, false)}{/each}
        </g>
        <path
            class="arrival"
            d={landOutline(
                [
                    ...polluted,
                    ...producers.flatMap(({ stock }) => stock),
                    ...cities.flatMap(({ center }) => cityHexes(center)),
                    ...inns.map(({ hex }) => hex)
                ],
                -4
            )}
            {@attach arrivals.ringNode}
        ></path>
    {/if}
    {#each zones as { playerId, path } (playerId)}
        <path class="zone-halo" d={path}></path>
        <path class="zone" d={path} stroke={session.colorOf(playerId)}></path>
    {/each}
    {#each marks as { hex, count } (hex)}
        <path class="mark" class:numbered d={hexPath(hex, numbered ? 4 : 6)}></path>
        {#if count !== undefined}
            {@const { x, y } = hexCenter(hex)}
            <text class="yield" {x} y={y + 14.5}>{count}</text>
        {/if}
    {/each}
    {#if inHand}{@render stand(inHand, true)}{/if}
    {#if builtCity !== undefined && session.me}
        {@render settlement(builtCity, session.me.playerId, true)}
    {/if}
    {#if builtInn !== undefined && session.me}
        {@render inn(builtInn, session.me.playerId, true)}
    {/if}
    {#if exploring !== undefined}<path class="chosen" d={hexPath(exploring, 2)}></path>{/if}
    {#each cleaning as hex (hex)}<path class="chosen" d={hexPath(hex, 3)}></path>{/each}
    {#if desk.pollutionPointed !== undefined}{@render pollution(desk.pollutionPointed)}{/if}
    {#each desk.pollutionChosen as hex (hex)}
        {@render pollution(hex)}
        <path class="chosen" d={hexPath(hex, 3)}></path>
    {/each}
    {#each desk.ordered ? [desk.ordered] : desk.toOrder as producer (producer.id)}
        <path class="opened" d={landOutline(producer.stock, -3)}></path>
        {#each desk.harvestPlaces(producer) as { hex, place, wished } (hex)}
            {@const { x, y } = hexCenter(hex)}
            <g class="turn" class:wished>
                <circle cx={x} cy={y} r="17"></circle>
                <text class="yield small" {x} y={y + 9}>{place}</text>
            </g>
        {/each}
    {/each}
    {#each pressable as hex (hex)}
        <path
            class="press"
            d={hexPath(hex)}
            role="button"
            tabindex="0"
            aria-label="Hex {hex}"
            onclick={() => press(hex)}
            onkeydown={(event) => onKey(event, hex)}
            onpointerenter={(event) => point(event, hex)}
            onpointermove={(event) => point(event, hex)}
            onpointerleave={() => desk.point(undefined)}
            onfocus={(event) => {
                if (event.currentTarget.matches(':focus-visible')) desk.point(hex)
            }}
        ></path>
    {/each}
    {#if yes}
        <g transform="translate({yes.x} {yes.y})">
            <g class="unzoomed">
                <g transform="translate({yes.shift.x} {yes.shift.y})">
                    <PlaceKeys
                        accept={{ label: landYes(session), onclick: () => void desk.accept() }}
                    />
                </g>
            </g>
        </g>
    {/if}
</svg>

<style>
    .map {
        display: block;
        user-select: none;
        -webkit-user-select: none;
    }

    .counter {
        fill: #ecdcb4;
        stroke: #2a1d12;
        stroke-width: 2;
    }

    .claim {
        stroke: #2a1d12;
        stroke-width: 1.6;
    }

    .beyond {
        fill: var(--aq-table-deep);
        fill-opacity: 0.5;
    }

    .parts {
        fill: none;
        stroke: #2a1d12;
        stroke-width: 1.2;
        stroke-opacity: 0.5;
    }

    .belt-under,
    .belt,
    .wall,
    .zone,
    .zone-halo,
    .opened {
        fill: none;
        stroke-linejoin: round;
    }

    .belt-under {
        stroke: #1b140e;
        stroke-width: 8;
    }

    .belt {
        stroke-width: 5;
    }

    .arrival {
        fill: none;
        stroke: var(--aq-paper-bright);
        stroke-width: 7;
        stroke-linejoin: round;
        pointer-events: none;
    }

    .city-bed {
        fill: #cfa868;
    }

    .wall {
        stroke-width: 6;
    }

    .zone-halo {
        stroke: var(--aq-paper-bright);
        stroke-width: 9.5;
    }

    .zone {
        stroke-width: 5.5;
    }

    .opened {
        stroke: var(--aq-paper-bright);
        stroke-width: 6;
    }

    .cube-under {
        fill: #1b140e;
    }

    .cube-top {
        fill: #fff;
        opacity: 0.28;
    }

    .cube-side {
        fill: #000;
        opacity: 0.3;
    }

    .cube text {
        font-family: var(--aq-body);
        font-size: 20px;
        font-weight: 700;
        text-anchor: middle;
    }

    .inn {
        stroke: #1b140e;
        stroke-width: 4;
        stroke-linejoin: round;
    }

    .door {
        fill: #1b140e;
    }

    .mark {
        fill: rgb(253 247 228 / 0.5);
        stroke: #1b140e;
        stroke-width: 2.4;
    }

    .mark.numbered {
        fill: var(--aq-paper-bright);
    }

    .yield {
        font-family: var(--aq-display);
        font-size: 43px;
        font-weight: 700;
        font-variation-settings: 'opsz' 9;
        text-anchor: middle;
        fill: var(--aq-ink);
    }

    .small {
        font-size: 26px;
    }

    .fouled {
        fill: #5d5a48;
    }

    .chosen {
        fill: none;
        stroke: var(--aq-paper-bright);
        stroke-width: 6;
        stroke-linejoin: round;
    }

    .turn circle {
        fill: rgb(253 247 228 / 0.6);
        stroke: #1b140e;
        stroke-width: 2.4;
    }

    .turn.wished circle {
        fill: var(--aq-paper-bright);
    }

    .turn:not(.wished) text {
        fill: var(--aq-ink-quiet);
    }

    .unzoomed {
        transform: scale(var(--render-unzoom, 1));
    }

    .press {
        fill: transparent;
        cursor: pointer;
        outline: none;
    }

    .press:focus-visible {
        stroke: var(--aq-paper-bright);
        stroke-width: 5;
    }
</style>
