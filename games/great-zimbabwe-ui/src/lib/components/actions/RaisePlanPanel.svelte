<script lang="ts">
    import { CRAFTSMEN, PlanBlock } from '@tabletop/great-zimbabwe'
    import { PlanCattle } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { craftsmanArt } from '$lib/utils/art.js'
    import Cattle from '../Cattle.svelte'

    const session = getGameSession()
    const plan = $derived(session.raisePlan)

    const BLOCKS: Record<PlanBlock, string> = {
        [PlanBlock.NoRitual]: 'not enough goods reach it',
        [PlanBlock.NotWithTheOthers]: 'the others take what it needs',
        [PlanBlock.NotFound]: 'too much to work out beside the others'
    }

    const rituals = $derived(
        (plan?.rituals ?? []).map((rite) => ({
            cell: rite.monumentCell,
            to: rite.level + 1,
            owner: rite.ownerId ? session.nameOf(rite.ownerId) : undefined,
            goods: rite.goods.map((offer, index) => ({
                key: `${index}:${offer.good.craftsmanId}`,
                name: CRAFTSMEN[offer.type].good,
                art: craftsmanArt(offer.type, false)
            })),
            cost: rite.cost,
            block: rite.block !== undefined ? BLOCKS[rite.block] : undefined
        }))
    )

    const held = $derived.by(() => {
        if (!plan) return ''
        switch (plan.cattleFrom) {
            case PlanCattle.AfterGift:
                return `This gift leaves you ${plan.cattle}`
            case PlanCattle.AfterGifts:
                return `The gifts so far leave you ${plan.cattle}`
            case PlanCattle.Held:
                return `You hold ${plan.cattle}`
            case PlanCattle.RoundBefore:
                return `You hold ${plan.cattle} now, before the revenues and gifts to come.`
        }
    })
    // What a round brings before the turn is not known, so a plan for it is held to nothing.
    const compared = $derived(plan !== undefined && plan.cattleFrom !== PlanCattle.RoundBefore)
    const spare = $derived(plan ? plan.cattle - plan.cost : 0)
    const others = $derived(session.planOpen.size > (plan?.rituals.length ?? 0))
</script>

{#if plan}
    <div class="plan" data-testid="gz-plan">
        {#if rituals.length === 0}
            <p class="hint">
                Press a monument of yours on the map to see what raising it would cost on your
                {plan.nextRound ? 'turn next round' : 'turn'}.
            </p>
        {:else}
            <div class="head">
                <span class="gz-display title"
                    >{plan.nextRound ? 'Plan for next round' : 'Plan for your turn'}</span
                >
                <ul class="rituals" aria-label="Monuments of the plan">
                    {#each rituals as rite (rite.cell)}
                        <li class:blocked={rite.block !== undefined}>
                            <span class="to"
                                >{rite.owner ? `${rite.owner}’s to` : 'To'} level {rite.to}</span
                            >
                            {#if rite.block}
                                <span class="block">{rite.block}</span>
                            {:else}
                                {#each rite.goods as good (good.key)}
                                    <img src={good.art} alt={good.name} />
                                {/each}
                                <span class="cost"><Cattle count={rite.cost} /></span>
                            {/if}
                        </li>
                    {/each}
                </ul>
                <button
                    type="button"
                    class="gz-button quiet clear"
                    onclick={() => session.clearPlan()}>Clear plan</button
                >
            </div>
            <p class="sum" data-testid="gz-plan-sum">
                <b>Costs {plan.cost} cattle{plan.cheapest ? '' : ' or less'}.</b>
                {#if plan.returned > 0}{plan.returned} comes back in Revenues.{/if}
                {held}{#if compared}{spare > 0
                        ? `, ${spare} more than it needs.`
                        : spare < 0
                          ? `, ${-spare} short of it.`
                          : ', just what it needs.'}{/if}
            </p>
            <p class="hint">
                Press a monument to {others ? 'add it or take it out' : 'take it out'}, a craftsman
                or resource in use to leave it out.
            </p>
        {/if}
    </div>
{/if}

<style>
    .plan {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 7px 12px 9px;
        border-top: 2px solid var(--gz-edge);
    }
    p {
        margin: 0;
    }
    .hint {
        font-size: 12.5px;
        color: var(--gz-bone-dim);
        text-align: center;
    }
    .head {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas: 'title rituals clear';
        align-items: center;
        gap: 5px 10px;
    }
    .title {
        grid-area: title;
        font-size: 17px;
        color: var(--gz-ochre);
    }
    .rituals {
        grid-area: rituals;
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin: 0;
        padding: 0;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 8px 3px 7px;
        border: 2px solid var(--gz-edge);
        border-radius: 6px;
        background: var(--gz-earth-high);
        font-size: 12.5px;
    }
    li.blocked {
        border-style: dashed;
    }
    .to {
        font-weight: 700;
        white-space: nowrap;
    }
    .block {
        color: var(--gz-bone-dim);
    }
    img {
        height: 28px;
        width: auto;
        border-radius: 2px;
    }
    .cost {
        display: flex;
        align-items: center;
        gap: 3px;
        font-family: var(--gz-display);
        font-size: 16px;
        font-weight: 700;
    }
    .clear {
        grid-area: clear;
        min-height: 30px;
        padding: 0 10px;
        font-size: 12.5px;
    }
    .sum {
        font-size: 13.5px;
    }
    .sum b {
        font-weight: 700;
    }
    .plan .head ~ .hint {
        text-align: left;
    }
    @media (max-width: 639px) {
        .plan {
            padding: 6px 10px 7px;
        }
        .head {
            grid-template-columns: minmax(0, 1fr) auto;
            grid-template-areas:
                'title clear'
                'rituals rituals';
        }
        .title {
            font-size: 15px;
        }
        li {
            gap: 5px;
            padding: 2px 6px;
        }
        img {
            height: 24px;
        }
        .clear {
            min-height: 28px;
        }
        .sum {
            font-size: 12.5px;
        }
        .hint {
            font-size: 12px;
        }
    }
</style>
