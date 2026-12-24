<script lang="ts">
    import {
        CAPABILITY_CARDS,
        Capability,
        asCapability,
        asHeadline,
        cardName
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        CAPABILITY_TEXTS,
        CONDITIONS,
        HEADLINE_TEXTS,
        KIND_NAMES,
        KIND_USE
    } from '$lib/utils/khyberText.js'
    import Requirement from './Requirement.svelte'

    // What a Headline or a Capability does, in words.
    let { cardId }: { cardId: number } = $props()

    const session = getGameSession()
    const headline = $derived(asHeadline(cardId))
    const capability = $derived(asCapability(cardId))
    const { slot, keeperId } = $derived(session.placeOf(cardId))
    const held = $derived(
        keeperId === undefined
            ? undefined
            : session.capabilitiesOf(keeperId).find((each) => each.cardId === cardId)
    )
    const condition = $derived(capability && CONDITIONS[capability]?.text)
</script>

{#if headline !== undefined}
    <p class="kind">Headline</p>
    <p>{HEADLINE_TEXTS[headline].text}</p>
    {#if slot}
        <p class="note">
            It comes to pass when it is bought, unless its buyer sabotages it. Still in the Free
            column when a turn ends, it comes to pass too.
        </p>
    {/if}
{:else if capability !== undefined}
    <p class="kind">{KIND_NAMES[CAPABILITY_CARDS[capability].kind]} capability</p>
    <p>{CAPABILITY_TEXTS[capability]}</p>
    <p class="note">{KIND_USE[CAPABILITY_CARDS[capability].kind]}</p>
    {#if !held?.awake}
        <h3>To activate</h3>
        <p class="needs">
            {#if condition}
                {cardName(capability)} becomes active once {condition}.
            {:else}
                <Requirement {capability} size={20} />
                <span>in your tableau at the same time</span>
            {/if}
        </p>
        <p class="note">
            From then on it stays active{capability === Capability.Trustworthy
                ? ' until you change loyalty'
                : ', whatever you lose'}. Still inactive when a Topple is bought, it is discarded.
        </p>
    {/if}
    {#if slot}
        <p class="note">
            Its buyer keeps it beside their tableau, where it takes no room, or tucks it behind a
            card in their tableau to give that one more star, up to three.
        </p>
    {/if}
{/if}

<style>
    p {
        margin: 0;
    }
    .kind {
        font-size: 16px;
        font-weight: 700;
    }
    .note {
        color: var(--pp-dim);
    }
    h3 {
        margin: 3px 0 0;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--pp-edge);
        font-size: 15px;
        font-weight: 700;
    }
    .needs {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 7px;
    }
</style>
