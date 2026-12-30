<script lang="ts">
    import {
        EMPIRE_ADJECTIVES,
        EMPIRE_NAMES,
        REGION_NAMES,
        SPECIAL_ACTION_NAMES,
        SpyPost,
        asCapability,
        asHeadline,
        cardName,
        isTopple,
        tableauDefinition,
        wazirName,
        type SpecialAction
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { modeArt, starArt, vignetteArt } from '$lib/utils/art.js'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import Pictogram from '../pieces/Pictogram.svelte'
    import RegionMark from '../pieces/RegionMark.svelte'
    import RupeeCoin from '../pieces/RupeeCoin.svelte'
    import SpyCubes from '../pieces/SpyCubes.svelte'
    import CapabilityFace from './CapabilityFace.svelte'
    import HeadlineFace from './HeadlineFace.svelte'

    // A card as it lies on the table: the parts of the printed card a player reads across the
    // table, at a size where a dozen fit. Pressing it opens the printed card, or chooses it while
    // the player is choosing one.
    let {
        cardId,
        small = false,
        rupees = 0,
        spies = [],
        usable = false,
        quiet = false,
        note
    }: {
        cardId: number
        small?: boolean
        rupees?: number
        spies?: { playerId: string; post: SpyPost }[]
        // The card's special actions can be pressed here.
        usable?: boolean
        // Nothing can be bought or played with it now.
        quiet?: boolean
        note?: string
    } = $props()

    const session = getGameSession()
    const topple = $derived(isTopple(cardId))
    const card = $derived(tableauDefinition(cardId))
    const headline = $derived(asHeadline(cardId))
    const capability = $derived(asCapability(cardId))
    // The stars it prints, and those of the capabilities tucked behind it.
    const augments = $derived(
        session.gameState.ownerOf(cardId)?.tableauCard(cardId)?.augments ?? []
    )
    const pressable = $derived(session.pressableCards.has(cardId))
    const chosen = $derived(session.chosenCards.has(cardId))
    const receding = $derived(session.choosingCards && !pressable && !chosen)
    const specials = $derived(usable ? session.specialsOf(cardId) : [])
    const used = $derived(session.gameState.turn.used.includes(cardId))
    // The region of the Wazir that has acted with it this turn.
    const hosting = $derived(
        session.gameState.wazirs?.find((wazir) => wazir.hostId === cardId)?.region
    )
    const plate = $derived(small ? 17 : 22)

    const spiesAt = (post: SpyPost) =>
        spies.filter((spy) => spy.post === post).map((spy) => spy.playerId)
    const patriotSpies = $derived(spiesAt(SpyPost.Patriot))
    const cardSpies = $derived(spiesAt(SpyPost.Card))
    const prizeSpies = $derived(spiesAt(SpyPost.Prize))

    function liveChoice(action: SpecialAction) {
        const choice = specials.find((each) => each.action === action)
        return choice && !choice.problem ? choice : undefined
    }
</script>

<div
    class="tile"
    class:small
    class:topple
    class:news={headline !== undefined || capability !== undefined}
    class:pressable
    class:chosen
    class:receding
    class:quiet={quiet && !pressable}
    data-card={cardId}
>
    <button
        type="button"
        class="cover"
        aria-label={card ? `${cardName(cardId)}, ${REGION_NAMES[card.region]}` : cardName(cardId)}
        aria-pressed={pressable || chosen ? chosen : undefined}
        onclick={() => session.pressCard(cardId)}
    ></button>
    {#if card}
        <span class="ribbon">
            <img class="medal" src={modeArt(card.mode)} alt="" />
            <span class="stars">
                {#each { length: card.rank }, index (index)}
                    <img src={starArt(card.mode)} alt="" />
                {/each}
                {#each augments as augment (augment)}
                    <img
                        class="added"
                        src={starArt(card.mode)}
                        alt=""
                        title="A star from {cardName(augment)}"
                    />
                {/each}
            </span>
        </span>
        <span class="head">
            {#if !small || !card.patriot}<RegionMark
                    region={card.region}
                    size={small ? 12 : 14}
                />{/if}
            <span class="region">{REGION_NAMES[card.region]}</span>
            {#if card.patriot}
                <span
                    class="patriot"
                    style:background={EMPIRE_COLORS[card.patriot]}
                    title="{EMPIRE_ADJECTIVES[card.patriot]} Patriot"
                >
                    {#if patriotSpies.length > 0}
                        <SpyCubes playerIds={patriotSpies} size={small ? 13 : 16} />
                    {/if}
                    <Pictogram name={card.patriot} size={small ? 13 : 17} />
                </span>
            {/if}
        </span>
        <span class="picture" style:background-image="url({vignetteArt(cardId)})">
            {#if cardSpies.length > 0}
                <span class="watching"
                    ><SpyCubes playerIds={cardSpies} size={small ? 16 : 20} /></span
                >
            {/if}
            {#if hosting}
                <span class="hosting" title="Acted with the {wazirName(hosting)} this turn"
                    ><Pictogram name="crown" size={small ? 13 : 17} /></span
                >
            {/if}
        </span>
        <span class="name">{card.name}</span>
        <span class="foot">
            {#each card.impacts as impact (impact)}
                <ActionPlate {impact} height={plate} />
            {/each}
            {#if card.regime}<ActionPlate regime={card.regime} height={plate} />{/if}
            {#each card.actions as action (action)}
                {@const live = liveChoice(action)}
                {#if live && !session.choosingCards}
                    <button
                        type="button"
                        class="use"
                        class:free={live.free}
                        title="{SPECIAL_ACTION_NAMES[action]}{live.free ? ', for free' : ''}"
                        aria-label="{SPECIAL_ACTION_NAMES[action]} with {cardName(cardId)}"
                        onclick={() => session.startSpecial(cardId, action)}
                    >
                        <ActionPlate {action} height={plate} />
                    </button>
                {:else}
                    <span class:spent={usable && used}><ActionPlate {action} height={plate} /></span
                    >
                {/if}
            {/each}
            {#if card.prize}
                <span
                    class="prize"
                    style:background={EMPIRE_COLORS[card.prize]}
                    title="{EMPIRE_ADJECTIVES[card.prize]} Loyalty Prize"
                >
                    {#if prizeSpies.length > 0}
                        <SpyCubes playerIds={prizeSpies} size={small ? 13 : 16} />
                    {/if}
                    <svg viewBox="0 0 10 16" width={small ? 6 : 8} aria-hidden="true">
                        <path d="M5 0 6.7 3V9.5H3.3V3ZM1 9.8H9V11.3H1ZM4.2 11.3H5.8V16H4.200Z"
                        ></path>
                    </svg>
                    <Pictogram name={card.prize} size={small ? 12 : 15} />
                </span>
            {/if}
        </span>
    {:else if headline !== undefined}
        <HeadlineFace {headline} />
    {:else if capability !== undefined}
        <CapabilityFace {capability} />
    {:else if topple}
        <span class="picture brick" style:background-image="url({vignetteArt(cardId)})"></span>
        <span class="check"
            >{session.supremeEmpire
                ? `${EMPIRE_NAMES[session.supremeEmpire]} is supreme`
                : 'Nobody is supreme'}</span
        >
    {/if}
    {#if rupees > 0}
        <span class="purse"><RupeeCoin count={rupees} size={small ? 36 : 50} /></span>
    {/if}
    {#if note}<span class="note">{note}</span>{/if}
</div>

<style>
    .tile {
        --medal: 25px;
        --ribbon: 30px;
        position: relative;
        display: grid;
        grid-template-columns: var(--ribbon) minmax(0, 1fr);
        grid-template-rows: 18px 57px 25px 27px;
        width: 100%;
        border-radius: 3px;
        background: var(--pp-paper) var(--pp-paper-art) center / 160px;
        color: var(--pp-ink);
        box-shadow: 0 0 0 1px #120c0e;
    }
    .tile.small {
        --medal: 19px;
        --ribbon: 23px;
        grid-template-rows: 15px 41px 25px 21px;
    }
    .cover {
        position: absolute;
        inset: 0;
        z-index: 1;
        border-radius: 3px;
        cursor: pointer;
    }
    .ribbon {
        grid-row: 1 / 3;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
        margin-left: 3px;
        padding-top: 3px;
        background: #70503f;
        clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 5px), 0 100%);
    }
    .medal {
        width: var(--medal);
        height: var(--medal);
    }
    .stars {
        display: flex;
        flex-direction: column;
        align-items: center;
    }
    .stars img {
        width: 13px;
        height: 13px;
    }
    .small .stars img {
        width: 9.5px;
        height: 9.5px;
    }
    /* A star that is not the card's own lies on a slip of its own. */
    .stars .added {
        margin-top: 2px;
        border-radius: 2px;
        background: var(--pp-ivory);
    }
    .head {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        padding-left: 5px;
        overflow: hidden;
        border-radius: 0 3px 0 0;
        border-bottom: 1px solid var(--pp-paper-edge);
    }
    .region {
        overflow: hidden;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 700;
        line-height: 1.1;
        letter-spacing: -0.02em;
    }
    .small .head {
        gap: 2px;
        padding-left: 2px;
    }
    .small .region {
        font-size: 11px;
        letter-spacing: -0.045em;
    }
    .patriot {
        align-self: stretch;
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 3px;
        margin-left: auto;
        padding: 0 5px;
        color: #fff;
    }
    .small .patriot {
        padding: 0 3px;
    }
    .picture {
        position: relative;
        min-width: 0;
        background-position: center bottom;
        background-repeat: no-repeat;
        background-size: cover;
    }
    .watching {
        position: absolute;
        left: 2px;
        bottom: 1px;
    }
    .hosting {
        position: absolute;
        left: 3px;
        top: 3px;
        padding: 4px 5px;
        border-radius: 3px;
        background: #67429a;
        color: #fff;
    }
    /* Players go by the names, so each has room for the longest whole, on two lines. */
    .name {
        grid-column: 1 / -1;
        align-self: center;
        padding: 0 5px;
        font-size: 13px;
        font-weight: 700;
        line-height: 0.96;
        letter-spacing: -0.01em;
        text-align: center;
        text-wrap: balance;
    }
    .small .name {
        padding: 0 3px;
        font-size: 11px;
        line-height: 1.08;
        letter-spacing: -0.02em;
    }
    .foot {
        grid-column: 1 / -1;
        display: flex;
        align-items: center;
        gap: 2px;
        min-width: 0;
        padding: 0 3px 2px;
    }
    .small .foot {
        gap: 1px;
        padding: 0 2px 1px;
    }
    /* On a narrow tile the icons give way before the Prize leaves the card. */
    .foot > :not(.prize) {
        min-width: 0;
    }
    .foot :global(.plate) {
        flex-shrink: 1;
        min-width: 0;
        max-width: 100%;
    }
    .use {
        position: relative;
        z-index: 2;
        display: inline-flex;
        margin: -3px;
        padding: 3px;
        border-radius: 5px;
        cursor: pointer;
    }
    /* A finger needs more than the plate to land on. */
    .use::after {
        content: '';
        position: absolute;
        inset: -6px -2px;
    }
    .use:hover {
        background: var(--pp-ink);
    }
    .use.free {
        background: var(--pp-ink);
    }
    .spent {
        opacity: 0.3;
    }
    .prize {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 2px;
        height: 20px;
        margin-left: auto;
        padding: 0 4px;
        border-radius: 2px;
        color: #fff;
    }
    .small .prize {
        gap: 0;
        height: 16px;
        padding: 0 1px;
    }
    .prize path {
        fill: #f6e58c;
    }
    /* Money decides what a card is worth taking, so it stands over the veils that dim the rest. */
    .purse {
        position: absolute;
        right: 2px;
        top: 29px;
        z-index: 1;
        pointer-events: none;
    }
    .small .purse {
        top: 22px;
    }
    .note {
        position: absolute;
        left: calc(var(--ribbon) + 3px);
        top: 21px;
        z-index: 1;
        padding: 1px 6px;
        border-radius: 3px;
        background: var(--pp-ink);
        color: var(--pp-ivory);
        font-size: 12.5px;
        font-weight: 700;
        white-space: nowrap;
        pointer-events: none;
    }
    .pressable .note {
        background: var(--pp-camel);
        color: var(--pp-camel-ink);
    }
    .news {
        grid-template-columns: minmax(0, 1fr);
    }
    .topple {
        grid-template-columns: 1fr;
        grid-template-rows: minmax(0, 1fr) 34px;
        min-height: 127px;
        background: #e9e6e1;
    }
    .topple.small {
        grid-template-rows: minmax(0, 1fr) 19px;
        min-height: 77px;
    }
    .topple .check {
        display: flex;
        font-weight: 700;
        align-items: center;
        justify-content: center;
        border-radius: 0 0 3px 3px;
        background: #1d1a1c;
        color: #fff;
        font-size: 12.5px;
    }
    .topple.small .check {
        font-size: 10px;
    }
    .brick {
        border-radius: 3px 3px 0 0;
        background-position: center;
        background-size: cover;
    }
    .pressable,
    .pressable.chosen {
        box-shadow:
            0 0 0 1px #120c0e,
            0 0 0 4px var(--pp-camel);
    }
    .chosen {
        box-shadow:
            0 0 0 1px #120c0e,
            0 0 0 4px var(--pp-ivory);
    }
    .pressable .cover:hover {
        background: rgb(255 255 255 / 0.18);
    }
    .receding::after,
    .quiet::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 3px;
        background: rgb(29 22 25 / 0.5);
        pointer-events: none;
    }
    .quiet::after {
        background: rgb(29 22 25 / 0.32);
    }
</style>
