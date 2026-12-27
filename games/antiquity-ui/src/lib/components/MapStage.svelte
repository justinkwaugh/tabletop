<script lang="ts">
    import { ScalingWrapper, visualClientRect } from '@tabletop/frontend-components'
    import { settledHexes, type HexId } from '@tabletop/antiquity'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { MediaQuery } from 'svelte/reactivity'
    import { HEX_HEIGHT, boxOf } from '$lib/map/mapShape.js'
    import { getGoodsFlights } from '$lib/animators/goodsFlights.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodsInFlight from './GoodsInFlight.svelte'
    import MapBoard from './MapBoard.svelte'
    import PlaceTabs from './PlaceTabs.svelte'
    import TurnBand from './TurnBand.svelte'
    import ZoneKeys from './ZoneKeys.svelte'
    import MapOptions from './phone/MapOptions.svelte'
    import PhoneAsk from './phone/PhoneAsk.svelte'
    import PhoneGoods from './phone/PhoneGoods.svelte'
    import PhoneStage from './phone/PhoneStage.svelte'
    import RailButton from './phone/RailButton.svelte'

    const session = getGameSession()
    const flights = getGoodsFlights()
    const { land } = session

    let scaler: ScalingWrapper | undefined = $state()
    let frame: HTMLElement | undefined = $state()
    let room: HTMLElement | undefined = $state()
    let width = $state(0)
    const snug = $derived(!session.compact && width < 560)
    let options = $state(false)

    const whole = $derived(boxOf(land.land.map.hexes.keys(), 14))
    function boxIn(hexes: Iterable<HexId>, margin: number) {
        const box = boxOf(hexes, margin)
        return { ...box, x: box.x - whole.x, y: box.y - whole.y }
    }
    const mine = $derived.by(() => {
        const { me } = session
        if (!me) return undefined
        const hexes = [...land.myZone, ...settledHexes(session.gameState.countryside, me.playerId)]
        return hexes.length === 0 ? undefined : boxIn(hexes, 10)
    })

    function toMine(animate = true) {
        if (mine) scaler?.focusRect(mine, { maxScale: 2.2, padding: 6, animate })
    }

    // On a phone the whole map is too small to choose a hex on, so it opens on the player's own
    // land and moves only for a choice that is out of sight or too small to press.
    const PRESSABLE = 25
    let shown: string | undefined
    const followPlayer: Attachment = () => {
        const { step, tool } = session
        const hexes = land.ordered ? land.orderable : [...land.targets.keys()]
        if (!session.compact || !scaler || !session.acting) return
        untrack(() => {
            if (step !== shown && !land.placingFirst) toMine(shown !== undefined)
            shown = step
            if (tool && hexes.length > 0) bringInView(hexes)
        })
    }

    function bringInView(hexes: readonly HexId[]) {
        const map = frame?.querySelector('svg.map')
        if (!room || !map) return
        const box = boxIn(hexes, 6)
        const drawn = visualClientRect(map)
        const view = visualClientRect(room)
        const scale = drawn.width / whole.width
        const left = drawn.left + box.x * scale
        const top = drawn.top + box.y * scale
        const inside =
            left >= view.left &&
            top >= view.top &&
            left + box.width * scale <= view.right &&
            top + box.height * scale <= view.bottom
        if (inside && scale * HEX_HEIGHT >= PRESSABLE) return
        scaler?.focusRect(box, { maxScale: Math.max(scale, 0.8), padding: 6, animate: true })
    }

    // The header and the panel come along into full screen on a phone, so the game can be played
    // there.
    const along = $derived(session.mapFills && session.compact)
    const sideways = new MediaQuery('(height < 480px) and (orientation: landscape)')

    const painted = $derived(session.preferences.values.mapStyle === 'painted')
    function changeStyle() {
        session.preferences.set({ mapStyle: painted ? 'plain' : 'painted' })
    }
</script>

{#snippet tools()}
    {#if mine}
        <button type="button" onclick={() => toMine()}>My land</button>
    {/if}
    <button type="button" aria-pressed={!painted} onclick={changeStyle}
        >{painted ? 'Plain' : 'Painted'} map</button
    >
    {#if !snug}<ZoneKeys />{/if}
{/snippet}

{#snippet board()}
    <div class="frame" class:compact={session.compact} bind:this={frame} {@attach followPlayer}>
        <ScalingWrapper
            bind:this={scaler}
            bind:expanded={session.mapFills}
            justify="center"
            controls={session.compact && !session.mapFills ? 'none' : 'top-left'}
            controlsYieldToTouch
            expandable
            renderAtViewScale
            overpan="both"
            maxScale={3}
            maxFitScale={1.6}
        >
            <MapBoard {room} />
            {#snippet overlay()}
                <div class="room" bind:this={room} {@attach flights.frameNode}></div>
                {#if snug}<div class="zones"><ZoneKeys /></div>{/if}
                {#if session.mapFills && mine}
                    <button type="button" class="home" onclick={() => toMine()}>My land</button>
                {/if}
            {/snippet}
            {#snippet toolbar()}
                {#if session.mapFills}<GoodsInFlight />{/if}
                {#if along}
                    <TurnBand />
                    {#if !sideways.current}<PhoneAsk />{/if}
                {/if}
            {/snippet}
            {#snippet below()}
                {#if along && !sideways.current}<PhoneGoods />{/if}
            {/snippet}
            {#snippet beside()}
                {#if along && sideways.current}
                    <div class="beside"><PhoneGoods /><PhoneAsk /></div>
                {/if}
            {/snippet}
        </ScalingWrapper>
    </div>
{/snippet}

{#if session.compact}
    <PhoneStage>
        {@render board()}
        {#snippet rail()}
            <RailButton
                picture="cities"
                label="Cities"
                disabled={!session.host.hasCities}
                onclick={() => session.goTo('cities')}
            />
            {#if mine}<RailButton picture="mine" label="My land" onclick={() => toMine()} />{/if}
            <RailButton
                picture="show"
                label="Layers"
                pressed={options}
                onclick={() => (options = !options)}
            />
            <RailButton picture="full" label="Enlarge" onclick={() => scaler?.expand()} />
            {#if options}<MapOptions onclose={() => (options = false)} />{/if}
        {/snippet}
    </PhoneStage>
{:else}
    <div class="place" bind:clientWidth={width}>
        <PlaceTabs {tools} />
        {@render board()}
    </div>
{/if}

<style>
    .place {
        display: flex;
        flex-direction: column;
        gap: 8px;
        height: 100%;
    }

    .frame {
        position: relative;
        flex: 1;
        min-height: 0;
        border: 1px solid #17120d;
        background: var(--aq-table-deep);
    }

    .compact {
        --full-screen-background: var(--aq-table-deep);
        --full-screen-padding: 0;
        height: 100%;
        border: 0;
    }

    button {
        padding: 2px 10px 3px;
        border: 1px solid #17120d;
        border-radius: 3px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1.35;
        white-space: nowrap;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    .zones {
        position: absolute;
        bottom: 8px;
        left: 8px;
        z-index: 2;
    }

    .home {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 2;
        min-height: 36px;
    }

    @media (hover: hover) {
        button:hover {
            background: var(--aq-paper-bright);
        }
    }

    .room {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    .beside {
        display: grid;
        grid-template: 'goods' auto 'ask' minmax(0, 1fr) / 280px;
        height: 100%;
    }
</style>
