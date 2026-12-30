<script lang="ts">
    import { STATIONS, STATION_NAMES, type StationType } from '@tabletop/horseless-carriage'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A part as it comes along the belt, with how many there still are when they run low.
    let { type, closed = false }: { type: StationType; closed?: boolean } = $props()
    const session = getGameSession()
    const { works } = session

    const LOW = 9
    const { width, height } = $derived(STATIONS[type])
    const cell = $derived(closed ? (session.compact ? 6 : 8.4) : session.compact ? 15 : 19.5)
    const left = $derived(works.leftOf(type))
    const chosen = $derived(works.tool?.kind === 'station' && works.tool.type === type)
    const brand = $derived((session.me ?? session.host).brand)
    const name = $derived(STATION_NAMES[type])

    // A drag takes the part to the floor. A finger pulls it up, as sideways it rolls the belt.
    const SLACK = 6
    const OVER_FINGER = 52
    let pressed: { x: number; y: number; pointerId: number } | undefined
    let isCarrying = false

    function down(event: PointerEvent & { currentTarget: HTMLElement }) {
        const { button, isPrimary, clientX, clientY, pointerId, currentTarget } = event
        isCarrying = false
        if (button !== 0 || !isPrimary) return
        pressed = { x: clientX, y: clientY, pointerId }
        // A quick mouse is off a small part before the drag has begun.
        currentTarget.setPointerCapture(pointerId)
    }

    function move({ clientX, clientY, pointerId, pointerType }: PointerEvent) {
        if (pressed?.pointerId !== pointerId) return
        const isMouse = pointerType === 'mouse'
        if (!isCarrying) {
            const [across, up] = [Math.abs(clientX - pressed.x), pressed.y - clientY]
            if (isMouse ? Math.hypot(across, up) < SLACK : up < SLACK || up < across) return
            isCarrying = true
        }
        works.carry(type, { x: clientX, y: isMouse ? clientY : clientY - OVER_FINGER })
    }

    function up() {
        pressed = undefined
        if (isCarrying) works.setDown()
    }

    function cancel() {
        pressed = undefined
        if (isCarrying) works.takeBack()
    }

    // The end of a drag is no press.
    function press() {
        if (isCarrying) isCarrying = false
        else works.take({ kind: 'station', type })
    }
</script>

<button
    type="button"
    class:chosen
    class:closed
    disabled={closed || left <= 0}
    aria-pressed={chosen}
    aria-label={name}
    title={closed ? name : left <= 0 ? `${name}: none left` : `${name}: ${left} left`}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={cancel}
    onclick={press}
>
    <img
        src={stationArt(type, brand).href}
        alt=""
        draggable="false"
        style:width="{width * cell}px"
        style:height="{height * cell}px"
    />
    {#if !closed && left < LOW}<b>{Math.max(0, left)}</b>{/if}
</button>

<style>
    button {
        position: relative;
        flex: none;
        outline: 1.5px solid var(--hc-on-belt);
        user-select: none;
        touch-action: pan-x;
        -webkit-touch-callout: none;
    }

    img {
        display: block;
        max-width: none;
        border: 1.5px solid #0a0a0a;
    }

    b {
        position: absolute;
        top: -10px;
        right: -8px;
        min-width: 22px;
        height: 22px;
        padding: 0 4px;
        border: 2px solid var(--hc-ink);
        border-radius: 12px;
        font-family: var(--hc-display);
        font-size: 12.5px;
        line-height: 18px;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    .chosen {
        outline: 4px solid var(--hc-pick);
        outline-offset: 1px;
    }

    button:disabled {
        outline-color: var(--hc-belt-line);
    }

    button:disabled img {
        opacity: 0.45;
    }

    button:disabled b {
        background: var(--hc-on-belt-quiet);
    }

    .closed {
        outline-width: 1px;
    }

    button:focus-visible {
        outline: 4px solid var(--hc-pick);
    }

    @media (hover: hover) {
        button:not(:disabled) {
            cursor: grab;
        }

        button:not(:disabled):active {
            cursor: grabbing;
        }

        button:not(:disabled, .chosen):hover {
            outline-width: 4px;
        }
    }
</style>
