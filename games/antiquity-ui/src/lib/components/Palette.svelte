<script lang="ts">
    import { BuildingType, Saint } from '@tabletop/antiquity'
    import type { Offer } from '$lib/model/cityDesk.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS, PALETTE } from '$lib/words/buildingWords.js'
    import CostTag from './CostTag.svelte'
    import Dealings from './Dealings.svelte'
    import HouseOffers, { HOUSES_IN_ROW } from './HouseOffers.svelte'
    import ListRow from './ListRow.svelte'
    import ListSection from './ListSection.svelte'
    import PieceIcon from './PieceIcon.svelte'

    let { dealings = true }: { dealings?: boolean } = $props()

    const session = getGameSession()
    const { city, market } = session

    const offers = $derived(new Map(city.offers.map((offer) => [offer.building, offer])))
    const groups = $derived(
        PALETTE.map(({ title, buildings }) => ({
            title,
            offers: buildings
                .map((building) => offers.get(building))
                .filter((offer) => offer !== undefined)
        })).filter((group) => group.offers.length > 0)
    )
    const tradesFirst = $derived(dealings && market.anyone)
    let allHouses = $state(false)
</script>

{#snippet offered({ building, cost, short, affordable, problem, left }: Offer)}
    <ListRow
        name={BUILDING_WORDS[building].short}
        gist={BUILDING_WORDS[building].gist}
        held={city.inHand === building}
        off={!affordable || problem !== undefined}
        onclick={() => city.pickUp(building)}
    >
        {#snippet shape()}<PieceIcon type={building} square={23} tallest={62} />{/snippet}
        {#snippet end()}
            <CostTag {cost} {short} size={25} />
            {#if problem}<span class="hurt">{problem}</span>
            {:else if !affordable}<span class="hurt"
                    >{short.wood + short.stone + short.food + short.luxury} short</span
                >
            {:else if left !== undefined && left <= 6}<span class="left">{left} left</span>{/if}
        {/snippet}
    </ListRow>
{/snippet}

{#if city.canRearrange}
    <ListSection title="Your cities">
        <ListRow
            name="Rearrange them"
            gist="Santa Barbara lets you move buildings and graves"
            onclick={() => city.startRearranging()}
        >
            {#snippet shape()}<PieceIcon
                    type={BuildingType.Cathedral}
                    square={23}
                    tallest={62}
                />{/snippet}
        </ListRow>
    </ListSection>
{/if}
{#if tradesFirst}<Dealings />{/if}
<ListSection
    title="Houses"
    note={session.me?.cities.hasGiftOf(Saint.Nicolo)
        ? 'pay for one, get a lower one free'
        : 'each brings a man'}
>
    {#snippet more()}
        {#if city.houses.length > HOUSES_IN_ROW}
            <button type="button" class="more" onclick={() => (allHouses = !allHouses)}
                >{allHouses ? 'Fewer' : `All ${city.houses.length}`}</button
            >
        {/if}
    {/snippet}
    <HouseOffers all={allHouses} />
</ListSection>
{#each groups as { title, offers } (title)}
    <ListSection {title} note="Cost" noteAtEnd>
        {#each offers as offer (offer.building)}{@render offered(offer)}{/each}
    </ListSection>
{/each}
{#if dealings && !tradesFirst}<Dealings />{/if}

<style>
    .more {
        flex: none;
        font-family: var(--aq-body);
        font-size: 14.5px;
        font-weight: 700;
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .hurt,
    .left {
        font-size: 13.5px;
        white-space: nowrap;
    }

    .hurt {
        color: var(--aq-list-hurt);
    }

    .left {
        font-weight: 500;
        color: var(--aq-list-quiet);
    }
</style>
