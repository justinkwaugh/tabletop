<script lang="ts">
    import { CampaignKind, GOODS, GOOD_NAMES } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CAMPAIGN_ART, CAMPAIGN_KIND_NAMES } from '$lib/utils/art.js'
    import { oneWayText } from '$lib/utils/describe.js'
    import { printedTileSize } from '$lib/utils/geometry.js'
    import GoodIcon from '../GoodIcon.svelte'
    import ActorPicker from './ActorPicker.svelte'

    const session = getGameSession()
    const tile = $derived(session.campaignTile)
    const good = $derived(session.campaignGood)
    const airplane = $derived(tile?.kind === CampaignKind.Airplane)
    const placed = $derived(session.ghost !== undefined)
    const nowhere = $derived(
        tile !== undefined &&
            good !== undefined &&
            session.spots.length === 0 &&
            session.edgeTargets.length === 0
    )
</script>

{#if session.marketeers.length > 1 || !session.marketeer}
    <div class="fc-row">
        <span class="fc-label">Who</span>
        <ActorPicker staff={session.marketeers} chosen={session.marketeer} />
    </div>
{/if}
{#if session.marketeer}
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
                    aria-label="{CAMPAIGN_KIND_NAMES[
                        offer.kind
                    ]} {offer.number}, {offer.width} by {offer.height}"
                    title="{CAMPAIGN_KIND_NAMES[offer.kind]} {offer.number}"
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
                <span class="fc-soft">No campaign tiles are left for this marketeer.</span>
            {/each}
        </span>
    </div>
{/if}
{#if tile}
    <div class="fc-row">
        <span class="fc-label">For</span>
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
        <span class="fc-label turns" class:hide-narrow={!session.willBeEternal}>Runs</span>
        {#if session.willBeEternal}
            <span class="forever fc-caps">For good</span>
        {:else}
            <span class="fc-row stepper">
                <button
                    type="button"
                    class="fc-chip"
                    aria-label="One turn shorter"
                    disabled={!session.canAct || session.campaignLength <= 1}
                    onclick={() => session.chooseLength(session.campaignLength - 1)}>−</button
                >
                <span class="length fc-caps"
                    >{session.campaignLength}
                    {session.campaignLength === 1 ? 'turn' : 'turns'}</span
                >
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
<p class="fc-prompt">
    {#if !session.marketeer}
        Choose the marketeer who starts a campaign.
    {:else if !tile}
        Choose the campaign to start.
    {:else if good === undefined}
        Choose what it advertises.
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
    {:else}
        Choose a marked square for the campaign; choose it again to turn it.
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
