<script lang="ts">
    import {
        CampaignKind,
        GOODS,
        GOOD_NAMES,
        type CampaignTile
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CAMPAIGN_ART, CAMPAIGN_KIND_NAMES } from '$lib/utils/art.js'
    import { oneWayText } from '$lib/utils/describe.js'
    import { printedTileSize } from '$lib/utils/geometry.js'
    import GoodIcon from '../GoodIcon.svelte'
    import ActorPicker from './ActorPicker.svelte'

    const session = getGameSession()
    const tile = $derived(session.campaignTile)
    const good = $derived(session.campaignGood)
    const job = $derived(session.campaignJob)
    const kind = $derived(tile?.kind)
    const fixedGood = $derived(session.campaignGoodFixed)
    const airplane = $derived(kind === CampaignKind.Airplane)
    const placed = $derived(session.ghost !== undefined)

    // Giant billboards carry no number and cover no squares.
    function tileName(offer: CampaignTile): string {
        const name = CAMPAIGN_KIND_NAMES[offer.kind]
        return offer.kind === CampaignKind.GiantBillboard ? name : `${name} ${offer.number}`
    }
    function tileLabel(offer: CampaignTile): string {
        return offer.kind === CampaignKind.GiantBillboard
            ? tileName(offer)
            : `${tileName(offer)}, ${offer.width} by ${offer.height}`
    }

    function turnsText(turns: number): string {
        return `${turns} ${turns === 1 ? 'turn' : 'turns'}`
    }
    const nowhere = $derived(
        tile !== undefined &&
            good !== undefined &&
            !session.campaignOffMap &&
            session.spots.length === 0 &&
            session.edgeTargets.length === 0
    )
</script>

{#if (job === undefined || job === 'marketeer') && (session.marketeers.length > 1 || !session.marketeer)}
    <div class="fc-row">
        <span class="fc-label">Who</span>
        <ActorPicker staff={session.marketeers} chosen={session.marketeer} />
    </div>
{/if}
{#if job !== undefined}
    <div class="fc-row">
        <span class="fc-label">Campaign</span>
        <span class="tiles">
            {#each session.campaignTiles as offer (offer.number)}
                {@const size = printedTileSize(offer)}
                <button
                    type="button"
                    class="tile"
                    class:on={tile?.number === offer.number}
                    disabled={!session.canAct}
                    aria-pressed={tile?.number === offer.number}
                    aria-label={tileLabel(offer)}
                    title={tileName(offer)}
                    onclick={() => session.chooseTile(offer)}
                >
                    <img
                        src={CAMPAIGN_ART[offer.number]}
                        alt=""
                        draggable="false"
                        style:width="calc(var(--unit) * {size.width})"
                        style:height="calc(var(--unit) * {size.height})"
                    />
                </button>
            {:else}
                <span class="fc-soft">No campaign tiles of this kind are left.</span>
            {/each}
        </span>
    </div>
{/if}
{#if tile}
    <div class="fc-row">
        <span class="fc-label">For</span>
        {#if fixedGood !== undefined}
            <span class="sole-good fc-caps">
                <GoodIcon good={fixedGood} size={24} />
                {GOOD_NAMES[fixedGood]}
            </span>
        {:else}
            <span class="fc-row goods">
                {#each GOODS as offer (offer)}
                    <button
                        type="button"
                        class="fc-chip"
                        class:on={good === offer}
                        disabled={!session.canAct}
                        aria-pressed={good === offer}
                        aria-label={GOOD_NAMES[offer]}
                        onclick={() => session.chooseGood(offer)}
                    >
                        <GoodIcon good={offer} size={24} />
                    </button>
                {/each}
            </span>
        {/if}
        <span class="fc-label turns" class:hide-narrow={!session.willBeEternal}>Runs</span>
        {#if session.willBeEternal}
            <span class="forever fc-caps">For good</span>
        {:else if session.campaignLengthFixed !== undefined}
            <span class="forever fc-caps">{turnsText(session.campaignLength)}</span>
        {:else}
            <span class="fc-row stepper">
                <button
                    type="button"
                    class="fc-chip"
                    aria-label="One turn shorter"
                    disabled={!session.canAct || session.campaignLength <= 1}
                    onclick={() => session.chooseLength(session.campaignLength - 1)}>−</button
                >
                <span class="length fc-caps">{turnsText(session.campaignLength)}</span>
                <button
                    type="button"
                    class="fc-chip"
                    aria-label="One turn longer"
                    disabled={!session.canAct || session.campaignLength >= session.maxLength}
                    onclick={() => session.chooseLength(session.campaignLength + 1)}>+</button
                >
            </span>
        {/if}
    </div>
{/if}
{#if session.mayAdvertiseTwo && good !== undefined}
    <div class="fc-row">
        <span class="fc-label">And</span>
        <span class="fc-row goods">
            {#each GOODS.filter((offer) => offer !== good) as offer (offer)}
                <button
                    type="button"
                    class="fc-chip"
                    class:on={session.secondGood === offer}
                    disabled={!session.canAct}
                    aria-pressed={session.secondGood === offer}
                    aria-label="Also {GOOD_NAMES[offer]}"
                    onclick={() => session.chooseSecondGood(offer)}
                >
                    <GoodIcon good={offer} size={24} />
                </button>
            {/each}
        </span>
        <span class="fc-soft">This airplane may carry a second item.</span>
    </div>
{/if}
<p class="fc-prompt">
    {#if job === undefined}
        Choose the marketeer who starts a campaign.
    {:else if !tile}
        Choose the campaign to start.
    {:else if good === undefined}
        Choose what it advertises.
    {:else if kind === CampaignKind.GiantBillboard}
        It stands in the rural area and advertises there, for good.
    {:else if kind === CampaignKind.GourmetGuide}
        {session.ghostReach.length === 0
            ? 'No house has a garden yet: it reaches nobody now.'
            : `It reaches every house with a garden: ${session.ghostReach.join(', ')}.`}
    {:else if nowhere}
        <span class="fc-warn">There is no room on the map for this campaign.</span>
    {:else if placed}
        {session.ghostReach.length === 0
            ? 'It reaches no house there.'
            : `It reaches ${session.ghostReach.length === 1 ? 'house' : 'houses'} ${session.ghostReach.join(', ')}.`}
        {#if session.turnProblem}
            <span class="fc-soft one-way">{oneWayText(session.turnProblem)}</span>
        {/if}
    {:else if airplane}
        Choose a marked edge of the map: the airplane flies over that row or column.
    {:else if job === 'radio'}
        Choose a marked square for the radio.
    {:else if job === 'mailbox'}
        Choose a marked square in the restaurant’s block{session.turnable.size > 0
            ? '; choose it again to turn the mailbox'
            : ''}.
    {:else}
        Choose a marked square for the campaign{session.turnable.size > 0
            ? '; choose it again to turn it'
            : ''}.
    {/if}
</p>

<style>
    .fc-prompt {
        margin: 0;
    }
    .tiles {
        --unit: 24px;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        align-items: center;
    }
    .tile {
        display: grid;
        place-items: center;
        min-width: 34px;
        min-height: 34px;
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
    }
    .tile img {
        display: block;
        box-sizing: content-box;
        border: 1.5px solid var(--fc-ink);
        border-radius: 4px;
        background: #fdf6e3;
    }
    .tile.on img {
        outline: 3px solid var(--fc-mustard);
        outline-offset: 1px;
    }
    .tile:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .one-way {
        display: block;
    }
    .goods {
        gap: 6px;
    }
    .goods .fc-chip {
        padding: 3px 5px;
    }
    .turns {
        margin-left: 6px;
    }
    .stepper {
        gap: 6px;
    }
    .length {
        min-width: 58px;
        text-align: center;
        font-size: 16px;
    }
    .forever {
        font-size: 16px;
    }
    .sole-good {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 16px;
    }
    @media (max-width: 639px) {
        .tiles {
            --unit: 20px;
        }
        .goods {
            gap: 4px;
        }
        .goods .fc-chip {
            min-width: 34px;
            min-height: 34px;
            padding: 2px 4px;
        }
        .turns {
            margin-left: 0;
        }
        .hide-narrow {
            display: none;
        }
        .stepper {
            gap: 3px;
        }
        .stepper .fc-chip {
            min-width: 30px;
            min-height: 34px;
            padding: 2px 6px;
        }
        .length {
            min-width: 50px;
            font-size: 15px;
        }
    }
</style>
