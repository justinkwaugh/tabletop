<script lang="ts">
    import { signedMoney, type MoneyFormat } from '../presentation/money.js'
    import { descriptionParagraphs } from './descriptionText.js'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import { contrastingTextColor } from '../colors/contrastingTextColor.js'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import PlaceText from '../places/PlaceText.svelte'
    import PhaseText from '../phases/PhaseText.svelte'
    import { ArtworkLoad } from '../presentation/artworkLoad.svelte.js'
    let {
        money,
        name,
        description,
        value,
        income,
        tokens = [],
        phaseColors = {},
        purchaseRange,
        imageUrl,
        color
    }: {
        money: MoneyFormat
        name: string
        description: string
        value?: number
        income?: number
        tokens?: readonly StationAppearance[]
        phaseColors?: Readonly<Record<string, string>>
        purchaseRange?: { minimum: number; maximum?: number }
        /** Published card artwork; once it has loaded it replaces the generated card. */
        imageUrl?: string
        /** The colour the card prints in, tinting its header. */
        color?: string
    } = $props()
    const artwork = new ArtworkLoad(() => imageUrl)
    const paragraphs = $derived(descriptionParagraphs(description))
</script>

{#snippet phaseText(text: string)}<PhaseText {text} {phaseColors} />{/snippet}

<div
    class="private-card"
    class:image={artwork.shown}
    class:artwork-stand-in={artwork.standingIn}
    {@attach artwork.holdStandIn}
    data-card-image={imageUrl ? true : undefined}
>
    {#if imageUrl}
        <img
            src={imageUrl}
            alt={name}
            hidden={!artwork.shown}
            onload={artwork.markLoaded}
            {@attach artwork.markLoadedIfCached}
        />
    {/if}
    {#if !artwork.shown}
        <header
            class:colored={!!color}
            style:--card-color={color}
            style:--card-ink={color ? contrastingTextColor(color) : undefined}
        >
            <div class="heading">
                <h3>{name}</h3>
                {#if tokens.length}<span class="tokens"
                        >{#each tokens as token, index (index)}<CompanyToken
                                appearance={token}
                                size={28}
                            />{/each}</span
                    >{/if}
            </div>
            {#if value !== undefined || income !== undefined || purchaseRange}
                <div class="values">
                    {#if income !== undefined}<span
                            >Income <strong
                                >{signedMoney(money, income)}{#if !purchaseRange}<small>
                                        / OR</small
                                    >{/if}</strong
                            ></span
                        >{/if}
                    {#if purchaseRange}<span class="value"
                            >Purchase <strong
                                >{money(
                                    purchaseRange.minimum
                                )}{#if purchaseRange.maximum !== undefined}–{money(
                                        purchaseRange.maximum
                                    )}{/if}</strong
                            ></span
                        >
                    {:else if value !== undefined}<span class="value"
                            >Value <strong>{money(value)}</strong></span
                        >{/if}
                </div>
            {/if}
        </header>
        {#if description}
            {#each paragraphs as paragraph, index (index)}
                <p>
                    {#if paragraph.intro}<strong class="intro">{paragraph.text}</strong
                        >{:else}<PlaceText text={paragraph.text} plain={phaseText} />{/if}
                </p>
            {/each}
        {/if}
    {/if}
</div>

<style>
    .private-card.image {
        border: 0;
        border-radius: 10px;
        background: none;
        line-height: 0;
    }
    .private-card.image img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 10px;
    }
    .private-card {
        border: 1px solid var(--rail-border, #c9baa5);
        border-radius: 8px;
        background: var(--rail-surface, #fffdf8);
        color: var(--rail-text, #514538);
        overflow: hidden;
        font-size: 12px;
        line-height: 1.45;
        font-weight: 400;
    }
    header {
        padding: 9px 12px;
        background: var(--rail-surface-raised, #efe7db);
    }
    /* The printed colour as the card prints it, with ink that reads on it. */
    header.colored {
        --rail-text: var(--card-ink);
        background: var(--card-color);
        color: var(--card-ink);
    }
    h3 {
        margin: 0;
        max-inline-size: 22ch;
        text-wrap: balance;
        font-size: 14px;
        font-weight: 650;
        line-height: 1.3;
    }
    .heading {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
    }
    .tokens {
        display: flex;
        flex-shrink: 0;
        gap: 4px;
    }
    .value {
        margin-left: auto;
        text-align: right;
    }
    .values {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 18px;
        margin-top: 5px;
        color: var(--rail-text, #786550);
        font-size: 11px;
    }
    strong {
        color: var(--rail-text, #514538);
        font-size: 12px;
        font-weight: 600;
        margin-left: 3px;
    }
    small {
        font-size: 10px;
        font-weight: 400;
    }
    p {
        margin: 0;
        padding: 9px 12px;
    }
    p + p {
        padding-top: 0;
    }
    .intro {
        margin-left: 0;
        color: inherit;
        font-size: inherit;
        font-weight: 700;
    }
</style>
