<script lang="ts">
    import { card, Suit } from '@tabletop/coiffeur-jass'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        CardArtRetries,
        CardArtRetryDelayMs,
        cardArt,
        retriedArt
    } from '$lib/utils/cardImages.js'
    import SuitIcon from './SuitIcon.svelte'

    let {
        cardId,
        selectable = false,
        chosen = false,
        dimmed = false,
        onclick
    }: {
        cardId: string
        selectable?: boolean
        chosen?: boolean
        dimmed?: boolean
        onclick?: () => void
    } = $props()

    const gameSession = getGameSession()
    const names = $derived(gameSession.cardNames)
    const style = $derived(gameSession.cardStyle)
    const label = $derived(names.card(cardId))
    const rank = $derived(names.index(card(cardId).rank))
    const suit = $derived(card(cardId).suit)
    // French hearts and diamonds print their indices in red.
    const red = $derived(style === 'french' && (suit === Suit.Roses || suit === Suit.Bells))

    const art = $derived(cardArt(cardId, style))
    // A picture that fails to load is asked for again a few times; until it comes the card shows
    // its index.
    let failure = $state({ art: '', attempt: 0, gaveUp: false })
    const attempt = $derived(failure.art === art ? failure.attempt : 0)
    const gaveUp = $derived(failure.art === art && failure.gaveUp)

    function retry(failed: string) {
        const next = attempt + 1
        if (next > CardArtRetries) {
            failure = { art: failed, attempt, gaveUp: true }
            return
        }
        setTimeout(() => {
            failure = { art: failed, attempt: next, gaveUp: false }
        }, CardArtRetryDelayMs * next)
    }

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
    class:dimmed
    aria-disabled={onclick ? !selectable : undefined}
    role={onclick ? undefined : 'img'}
    aria-label={label}
    title={label}
    onclick={onclick ? activate : undefined}
>
    <span class="face" class:red aria-hidden="true">
        <span class="index">
            <span class="rank">{rank}</span>
            <span class="small"><SuitIcon {suit} {style} /></span>
        </span>
        {#if !art}
            <span class="pip"><SuitIcon {suit} {style} /></span>
            <span class="index bottom">
                <span class="rank">{rank}</span>
                <span class="small"><SuitIcon {suit} {style} /></span>
            </span>
        {/if}
        {#if art && !gaveUp}
            <img
                class="art"
                src={retriedArt(art, attempt)}
                alt=""
                draggable="false"
                onerror={() => retry(art)}
            />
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
        left: 56%;
        width: 52%;
        aspect-ratio: 1;
        transform: translate(-50%, -50%);
    }

    .art {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        user-select: none;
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

    .chosen {
        --drop: 5px;
        --drop-color: rgb(0 0 0 / 0.4);
        transform: translateY(-14%);
    }

    .chosen .face {
        outline: 3px solid #6fcf97;
    }

    .dimmed .face::after {
        content: '';
        position: absolute;
        inset: 0;
        background: rgb(0 0 0 / 0.4);
    }
</style>
