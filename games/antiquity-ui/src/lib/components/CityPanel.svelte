<script lang="ts">
    import { storageCapacity } from '@tabletop/antiquity'
    import { canExchange } from '$lib/model/payment.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import { counted } from '$lib/words/goodWords.js'
    import { cityPrompt, dealWords } from '$lib/words/prompts.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import BuildingNote from './BuildingNote.svelte'
    import Deal from './Deal.svelte'
    import Man from './Man.svelte'
    import Offers from './Offers.svelte'
    import Palette from './Palette.svelte'
    import PanelFrame from './PanelFrame.svelte'
    import Payment from './Payment.svelte'
    import PiecesAside from './PiecesAside.svelte'
    import RoundForecast from './RoundForecast.svelte'
    import RoundRecap from './RoundRecap.svelte'
    import SaintChoice from './SaintChoice.svelte'
    import SaintName from './SaintName.svelte'

    const session = getGameSession()
    const { city, market } = session

    const inHand = $derived(city.inHand)
    const free = $derived(city.men?.free ?? 0)

    const page = $derived.by(() => {
        if (city.draft) return 'rearranging'
        if (market.isDealing) return 'dealing'
        return city.choosesSaint ? 'saints' : 'offers'
    })

    const warnings = $derived.by(() => {
        const { forecast } = city
        const lost = forecast ? forecast.held - forecast.kept : 0
        return [
            ...(free > 0 && city.canMan ? [counted(free, 'man idle', 'men idle')] : []),
            ...(lost > 0 ? [counted(lost, 'good lost', 'goods lost')] : [])
        ]
    })
</script>

{#snippet head()}
    <div class="head">
        {#if city.draft}
            <p>
                Everything goes back into your cities, in any of them.{#if city.draft.gravesAside > 0}
                    <b>{counted(city.draft.gravesAside, 'grave')} to put back.</b>{/if}
            </p>
            <div class="row">
                {#if city.rearrangeProblem && city.aside.length === 0}
                    <span class="hurt">{city.rearrangeProblem}</span>
                {/if}
            </div>
        {:else if market.isDealing}
            <p>
                {dealWords(session)}
            </p>
        {:else if city.looked}
            <BuildingNote building={city.looked} />
        {:else if inHand !== undefined}
            <p>
                {#if city.choosesSaint && city.saint}
                    <SaintName saint={city.saint} /> {SAINT_WORDS[city.saint].aim} to win.
                {:else if city.spot?.size}
                    <b>Keeps {counted(storageCapacity(city.spot.size), 'good')}</b> while a man works
                    there.
                {:else if city.laysOut}
                    Any rectangle of an even number of squares. Each square keeps one good.
                {:else}
                    {BUILDING_WORDS[inHand].use}
                {/if}
            </p>
            <div class="row">
                <Payment
                    payment={city.payment}
                    short={city.short}
                    exchangeable={(index) =>
                        city.estate !== undefined &&
                        city.payment !== undefined &&
                        canExchange(city.cost, city.estate.goods, city.payment, index)}
                    onexchange={(index) => city.exchange(index)}
                />
            </div>
        {:else}
            <p class="men">
                {#if free > 0 && session.me}
                    <Man fill={session.colorOf(session.me.playerId)} size={19} />
                    <span
                        ><b>{counted(free, 'man', 'men')} free.</b>
                        {city.hasWork
                            ? 'Choose where to send one.'
                            : 'No building needs one.'}</span
                    >
                {:else if city.men?.total === 0}
                    <span>You have no men yet. Every house brings one.</span>
                {:else}
                    <span
                        ><b>All your men are at work.</b>
                        {#if city.hasMenToRecall}Choose one to take him back.{/if}</span
                    >
                {/if}
            </p>
            {#if city.clearable > 0}
                <p>
                    <b>Your Hospital clears {counted(city.clearable, 'more grave')}.</b> Choose them in
                    your cities.
                </p>
            {/if}
            {#if city.forecast}<RoundForecast forecast={city.forecast} />{/if}
        {/if}
    </div>
{/snippet}

{#snippet primary()}
    {#if city.draft}
        <button
            type="button"
            class="aq-button go wide"
            disabled={city.rearrangeProblem !== undefined || session.busy}
            onclick={() => city.commitRearranging()}>Keep this order</button
        >
    {:else if market.isDealing}
        <button
            type="button"
            class="aq-button go wide"
            disabled={market.problem !== undefined || session.busy}
            onclick={() => market.commit()}>{market.withBank ? 'Trade' : 'Make the offer'}</button
        >
    {:else}
        <button
            type="button"
            class="aq-button go wide"
            disabled={!city.canFinish || city.spot !== undefined || session.busy}
            onclick={() => city.finish()}
            >Finish your cities{#if warnings.length > 0}<small>{warnings.join(', ')}</small
                >{/if}</button
        >
    {/if}
{/snippet}

<PanelFrame
    title={cityPrompt(session)}
    {head}
    foot={primary}
    {page}
    sideways={!market.isDealing}
    steady
>
    {#if city.draft}
        <PiecesAside />
    {:else if market.isDealing}
        <Deal />
    {:else if city.choosesSaint}
        <SaintChoice />
    {:else}
        <Offers />
        <RoundRecap />
        <Palette />
    {/if}
</PanelFrame>

<style>
    .head {
        display: flex;
        flex-direction: column;
        flex: 1;
        font-size: 15.5px;
        line-height: 1.3;
    }

    p {
        margin: 3px 0 0;
    }

    .men {
        display: flex;
        align-items: flex-start;
        gap: 8px;
    }

    .row {
        display: flex;
        flex: 1;
        align-items: flex-end;
        justify-content: space-between;
        gap: 8px;
        padding-top: 7px;
    }

    .hurt {
        font-weight: 700;
        color: var(--aq-rubric);
    }

    small {
        margin-left: 8px;
        font-size: 14.5px;
        font-weight: 500;
    }
</style>
