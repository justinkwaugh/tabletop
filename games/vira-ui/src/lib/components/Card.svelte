<script lang="ts">
    import { card, isRed } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardName } from '$lib/utils/cardFaces.js'
    import { classicFace } from '$lib/utils/classicCards.js'
    import SuitIcon from './SuitIcon.svelte'

    // `chosen`: picked to play. `marked`: chosen to discard. `kept`: chosen to keep, in gask.
    let {
        cardId,
        selectable = false,
        chosen = false,
        marked = false,
        kept = false,
        dimmed = false,
        onclick
    }: {
        cardId: string
        selectable?: boolean
        chosen?: boolean
        marked?: boolean
        kept?: boolean
        dimmed?: boolean
        onclick?: () => void
    } = $props()

    const label = $derived(cardName(cardId))
    const rank = $derived(card(cardId).rank)
    const suit = $derived(card(cardId).suit)
    const red = $derived(isRed(suit))

    // The viewer's choice of pack. A classic face that fails to load gives way to the minimalist one.
    const gameSession = getGameSession()
    const art = $derived(gameSession.classicCards ? classicFace(cardId) : undefined)
    let failed: string | undefined = $state()

    // A card that cannot be chosen stays focusable, so the keyboard can still open it to look.
    function activate() {
        if (selectable) onclick?.()
    }
</script>

<svelte:element
    this={onclick ? 'button' : 'div'}
    type={onclick ? 'button' : undefined}
    class="card"
    class:selectable
    class:chosen
    class:marked
    class:kept
    class:dimmed
    aria-disabled={onclick ? !selectable : undefined}
    role={onclick ? undefined : 'img'}
    aria-label={label}
    title={label}
    onclick={onclick ? activate : undefined}
>
    <span class="face" class:red aria-hidden="true">
        {#if art !== undefined && art !== failed}
            <img src={art} alt="" draggable="false" onerror={() => (failed = art)} />
        {:else}
            <span class="index">
                <span class="rank">{rank}</span>
                <span class="small"><SuitIcon {suit} /></span>
            </span>
            <span class="pip"><SuitIcon {suit} /></span>
            <span class="index bottom">
                <span class="rank">{rank}</span>
                <span class="small"><SuitIcon {suit} /></span>
            </span>
        {/if}
    </span>
</svelte:element>

<style>
    /* Depth is a flat shape behind the face, the selection rings are outlines, and a dimmed card is
       covered by a flat dark fill: nothing here is drawn offscreen, so cards repaint cheaply on
       phones (docs/phone-rendering.md). Only the lift is animated. */
    .card {
        --radius: calc(var(--card-w, 80px) * 0.08);
        --drop: 1px;
        --drop-color: rgb(0 0 0 / 0.45);
        position: relative;
        display: block;
        width: var(--card-w, 80px);
        height: calc(var(--card-w, 80px) * 1.6);
        padding: 0;
        border: none;
        background: none;
        transition: transform 120ms ease;
    }

    .card::before {
        content: '';
        position: absolute;
        inset: var(--drop) 0 calc(-1 * var(--drop));
        border-radius: var(--radius);
        background: var(--drop-color);
    }

    .face {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        border-radius: var(--radius);
        border: 1px solid #b9ae95;
        background: #f7f3ec;
        color: #2b2620;
    }

    img {
        display: block;
        width: 100%;
        height: 100%;
        max-width: none;
        pointer-events: none;
    }

    .face.red {
        color: #b3261e;
    }

    /* The corner index: rank over a small suit sign, kept at the left edge so an overlapped card
       in the hand still shows it. */
    .index {
        position: absolute;
        top: 4%;
        left: 5%;
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 24%;
        line-height: 1;
    }

    .index.bottom {
        top: auto;
        left: auto;
        right: 5%;
        bottom: 4%;
        rotate: 180deg;
    }

    .rank {
        font-size: calc(var(--card-w, 80px) * 0.24);
        font-weight: 800;
        letter-spacing: -0.04em;
    }

    .small {
        width: 100%;
        aspect-ratio: 1;
        margin-top: 4%;
    }

    .pip {
        position: absolute;
        top: 50%;
        left: 50%;
        width: 52%;
        aspect-ratio: 1;
        transform: translate(-50%, -50%);
    }

    .card[aria-disabled='true'] {
        cursor: default;
    }

    .selectable {
        --drop: 3px;
        --drop-color: rgb(0 0 0 / 0.4);
        cursor: pointer;
    }

    .selectable .face {
        outline: 2px solid #f2c94c;
    }

    .selectable:hover {
        transform: translateY(-8%);
    }

    .chosen,
    .kept {
        --drop: 5px;
        --drop-color: rgb(0 0 0 / 0.4);
        transform: translateY(-14%);
    }

    .chosen .face,
    .kept .face {
        outline: 3px solid #6fcf97;
    }

    .marked {
        --drop: 5px;
        --drop-color: rgb(0 0 0 / 0.4);
        transform: translateY(-14%);
    }

    .marked .face {
        outline: 3px solid #e8853d;
    }

    .marked .face::after {
        content: '';
        position: absolute;
        inset: 0;
        background: rgb(232 133 61 / 0.18);
    }

    .dimmed .face::after {
        content: '';
        position: absolute;
        inset: 0;
        background: rgb(0 0 0 / 0.4);
    }
</style>
