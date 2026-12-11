<script lang="ts">
    import {
        CardUse,
        ERA_DEFINITIONS,
        KINGDOMS,
        MachineState,
        NATIONS,
        RequestKind,
        WaterworkKind,
        hex,
        landType,
        type NationId
    } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Tool } from '$lib/model/selection.js'
    import Amount from './Amount.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const machineState = $derived(gameState.machineState)
    const valid = $derived(session.validActionTypes)
    const money = $derived(session.myPlayerId ? gameState.money(session.myPlayerId) : 0)

    // Amounts the player is weighing up, before one press sends them.
    let offers: Partial<Record<NationId, number>> = $state({})
    let assimilations: Partial<Record<NationId, number>> = $state({})
    let nationBid = $state(0)
    let primogenitureBid = $state(0)

    $effect(() => {
        nationBid = Math.max(nationBid, session.minimumNationBid)
    })
    $effect(() => {
        primogenitureBid = Math.max(primogenitureBid, session.minimumPrimogenitureBid)
    })

    const kingdomId = $derived(session.turnKingdomId)
    const kingdom = $derived(kingdomId ? gameState.kingdom(kingdomId) : undefined)
    const kingdomName = $derived(kingdomId ? KINGDOMS[kingdomId].name : '')

    function area(hexId: string): string {
        return hex(hexId).city ? `${hexId} (city)` : `${hexId} (${landType(hexId)})`
    }

    function digLine(): string {
        const cost = session.pathCost
        if (!cost) return ''
        const canals = `${cost.canals} canal${cost.canals === 1 ? '' : 's'}`
        const junctions =
            cost.junctions > 0
                ? ` and ${cost.junctions} junction${cost.junctions === 1 ? '' : 's'}`
                : ''
        return `Dig ${canals}${junctions}?`
    }

    const USE_NAME: Record<CardUse, string> = {
        [CardUse.Reservoir]: 'Reservoir',
        [CardUse.Pump]: 'Pump',
        [CardUse.Crew]: 'Hire a crew'
    }
</script>

{#snippet line(text: string)}
    <p class="line">{text}</p>
{/snippet}

<div class="panel">
    {#if machineState === MachineState.DividingNations && session.treatyNationId}
        {@const nationId = session.treatyNationId}
        {@render line(
            `The treaty offers ${NATIONS[nationId].name} for ${session.treatyPrice} SPL. Take it, make an offer for a later nation, or pass.`
        )}
        <div class="row">
            <button
                class="ur-button"
                disabled={!session.canAct || !valid.includes('AcquireNation')}
                onclick={() => session.acquireNation()}
                >Take {NATIONS[nationId].name} · {session.treatyPrice}</button
            >
            <button
                class="ur-button plain"
                disabled={!session.canAct}
                onclick={() => session.passNations()}>Pass</button
            >
        </div>
        {#if session.offerableNations.length > 0}
            <div class="offers">
                {#each session.offerableNations as offerId (offerId)}
                    {@const minimum = session.minimumOffer(offerId)}
                    {@const amount = Math.max(offers[offerId] ?? minimum, minimum)}
                    <div class="offer">
                        <span class="what">{NATIONS[offerId].name}</span>
                        <Amount
                            label="Offer for {NATIONS[offerId].name}"
                            bind:value={() => amount, (next) => (offers[offerId] = next)}
                            min={minimum}
                            max={money}
                        />
                        <button
                            class="ur-button warm"
                            disabled={!session.canAct}
                            onclick={() => session.offerForNation(offerId, amount)}>Offer</button
                        >
                    </div>
                {/each}
            </div>
        {/if}
    {:else if machineState === MachineState.NationAuction && session.nationAuction}
        {@const auction = session.nationAuction}
        {@render line(
            `${NATIONS[auction.nationId].name} goes to the highest bidder: ${auction.highBid} SPL from ${session.nameOf(auction.highBidderId)}.`
        )}
        <div class="row">
            <Amount
                label="Your bid"
                bind:value={nationBid}
                min={session.minimumNationBid}
                max={money}
            />
            <button
                class="ur-button warm"
                disabled={!session.canAct || nationBid > money}
                onclick={() => session.bidForNation(nationBid)}>Bid</button
            >
            <button
                class="ur-button plain"
                disabled={!session.canAct}
                onclick={() => session.declineNation()}>Withdraw</button
            >
        </div>
    {:else if machineState === MachineState.Settlement}
        {#if session.tool === Tool.Barahshum}
            {@render line('Choose the area where Barahshum digs its canal.')}
        {:else if session.tool === Tool.Buy && session.target}
            {@const hexId = session.target}
            {@render line(`Settle ${area(hexId)}?`)}
            <div class="row">
                {#if session.buyable.includes(hexId)}
                    <button
                        class="ur-button"
                        disabled={!session.canAct}
                        onclick={() => session.buyLand(hexId)}
                        >Settle · {session.purchasePrice(hexId)} SPL</button
                    >
                {/if}
                {#if session.derForests.includes(hexId)}
                    <button
                        class="ur-button warm"
                        disabled={!session.canAct}
                        onclick={() => session.useDer(hexId)}>Take it through Der</button
                    >
                {/if}
            </div>
        {:else if session.tool === Tool.Sell && session.picks.length > 0}
            {@render line(
                `Sell ${session.picks.join(', ')} for ${session.saleProceeds} SPL. Add more ${landType(session.picks[0])} areas to sell them together.`
            )}
            <div class="row">
                <button
                    class="ur-button warm"
                    disabled={!session.canAct}
                    onclick={() => session.sellPicked()}>Sell · {session.saleProceeds} SPL</button
                >
            </div>
        {:else}
            {@render line(
                gameState.settlement?.turn.bought
                    ? 'You may still sell land or bid for primogeniture.'
                    : 'Choose an area to settle, or your own land to sell.'
            )}
        {/if}
        <div class="row">
            {#if valid.includes('BidPrimogeniture')}
                <span class="what">Primogeniture</span>
                <Amount
                    label="Bid for primogeniture"
                    bind:value={primogenitureBid}
                    min={session.minimumPrimogenitureBid}
                    max={money}
                    step={1}
                />
                <button
                    class="ur-button plain"
                    disabled={!session.canAct || primogenitureBid > money}
                    onclick={() => session.bidPrimogeniture(primogenitureBid)}>Bid</button
                >
            {/if}
            {#if valid.includes('DissolveBarahshum') && session.tool !== Tool.Barahshum}
                <button class="ur-button plain" onclick={() => session.chooseTool(Tool.Barahshum)}
                    >Dissolve Barahshum</button
                >
            {/if}
            <span class="spacer"></span>
            {#if valid.includes('EndSettlementTurn')}
                <button
                    class="ur-button"
                    disabled={!session.canAct}
                    onclick={() => session.endSettlementTurn()}>End turn</button
                >
            {:else if valid.includes('PassSettlement')}
                <button
                    class="ur-button plain"
                    disabled={!session.canAct}
                    onclick={() => session.passSettlement()}>Pass</button
                >
            {/if}
        </div>
    {:else if machineState === MachineState.EriduDigging}
        {@render line(
            session.picks.length < 2
                ? 'Eridu’s diggers may dig a canal for free. Lay it out on the map, from a river or canal.'
                : (session.pathProblem ?? digLine())
        )}
        <div class="row">
            <button
                class="ur-button"
                disabled={!session.canAct || session.pathProblem !== undefined}
                onclick={() => session.digCanal()}>Dig</button
            >
            <button
                class="ur-button plain"
                disabled={!session.canAct}
                onclick={() => session.skipEridu()}>Leave them idle</button
            >
        </div>
    {:else if machineState === MachineState.BarahshumWindow}
        {#if session.tool === Tool.Barahshum}
            {@render line('Choose the area where Barahshum digs its canal.')}
        {:else}
            {@render line(
                `Before ${kingdomName ? kingdomName + '’s' : 'the next'} turn you may dissolve Barahshum: it digs one canal and is gone.`
            )}
            <div class="row">
                <button class="ur-button warm" onclick={() => session.chooseTool(Tool.Barahshum)}
                    >Dissolve Barahshum</button
                >
                <button
                    class="ur-button plain"
                    disabled={!session.canAct}
                    onclick={() => session.keepBarahshum()}>Keep it</button
                >
            </div>
        {/if}
    {:else if machineState === MachineState.StateTurn && kingdom}
        <p class="line">
            <b>{kingdomName}</b> · treasury {kingdom.treasury} SPL{#if session.myPlayerId}{' '}·
                your purse {money} SPL{/if}
        </p>
        {#if session.forcedToSell}
            {@render line(
                `${kingdomName} has no digging crew and cannot pay for one. Sell land to raise the money, or let the state fall to revolution.`
            )}
            <div class="row">
                {#if session.picks.length > 0}
                    <button
                        class="ur-button warm"
                        disabled={!session.canAct}
                        onclick={() => session.sellPicked()}
                        >Sell {session.picks.join(', ')} · {session.saleProceeds} SPL</button
                    >
                {/if}
                <span class="spacer"></span>
                {#if valid.includes('Revolt')}
                    <button
                        class="ur-button warm"
                        disabled={!session.canAct}
                        onclick={() => session.revolt()}>Revolution</button
                    >
                {/if}
            </div>
        {:else if session.tool === Tool.Dig && session.diggingBudget}
            {@render line(
                session.picks.length < 2
                    ? 'Lay out the canal on the map, from a river, canal or reservoir.'
                    : (session.pathProblem ?? digLine())
            )}
            <div class="row">
                <button
                    class="ur-button"
                    disabled={!session.canAct || session.pathProblem !== undefined}
                    onclick={() => session.digCanal()}>Dig</button
                >
            </div>
        {:else if session.tool === Tool.Reservoir || session.tool === Tool.Pump || (session.tool === Tool.Calah && session.target)}
            {@render line(
                session.sites.length > 0
                    ? `Choose where to build the ${session.tool === Tool.Pump || session.target === WaterworkKind.Pump ? 'pump' : 'reservoir'}.`
                    : 'There is nowhere it can be built.'
            )}
        {:else if session.tool === Tool.Calah}
            {@render line('Dissolve Calah for a free waterwork next to its city:')}
            <div class="row">
                <button
                    class="ur-button"
                    onclick={() => session.chooseCalahKind(WaterworkKind.Reservoir)}
                    >Reservoir</button
                >
                <button
                    class="ur-button"
                    onclick={() => session.chooseCalahKind(WaterworkKind.Pump)}>Pump</button
                >
            </div>
        {:else}
            {#if session.needsCrew}
                {@render line(`${kingdomName} must hire a digging crew before anything else.`)}
            {/if}
            <div class="row tools">
                {#if valid.includes('DigCanal')}
                    {#each session.idleCrews as crew (crew.id)}
                        <button class="ur-button" onclick={() => session.chooseCrew(crew.id)}
                            >Dig · crew {ERA_DEFINITIONS[crew.era].crew.label}</button
                        >
                    {/each}
                {/if}
                {#if valid.includes('BuyCard')}
                    {#each [CardUse.Reservoir, CardUse.Pump, CardUse.Crew] as use (use)}
                        {#if !session.needsCrew || use === CardUse.Crew}
                            <button
                                class="ur-button {use === CardUse.Crew ? 'warm' : ''}"
                                disabled={!session.canAct || !session.canAffordCard(use)}
                                onclick={() =>
                                    use === CardUse.Crew
                                        ? session.hireCrew()
                                        : session.chooseTool(
                                              use === CardUse.Pump ? Tool.Pump : Tool.Reservoir
                                          )}>{USE_NAME[use]} · {session.cardPrice(use)}</button
                            >
                        {/if}
                    {/each}
                {/if}
                {#if valid.includes('DissolveCalah')}
                    <button class="ur-button plain" onclick={() => session.chooseTool(Tool.Calah)}
                        >Dissolve Calah</button
                    >
                {/if}
            </div>
            {#if session.assimilable.length > 0 && valid.includes('ProposeAssimilation')}
                <div class="offers">
                    {#each session.assimilable as nationId (nationId)}
                        {@const range = session.assimilationRange(nationId)}
                        {@const price = Math.min(
                            Math.max(assimilations[nationId] ?? range.min, range.min),
                            range.max
                        )}
                        <div class="offer">
                            <span class="what">Assimilate {NATIONS[nationId].name}</span>
                            <Amount
                                label="Price for {NATIONS[nationId].name}"
                                bind:value={() => price, (next) => (assimilations[nationId] = next)}
                                min={range.min}
                                max={range.max}
                            />
                            <button
                                class="ur-button warm"
                                disabled={!session.canAct || price > kingdom.treasury}
                                onclick={() => session.proposeAssimilation(nationId, price)}
                                >Offer</button
                            >
                        </div>
                    {/each}
                </div>
            {/if}
            <div class="row">
                <span class="spacer"></span>
                {#if valid.includes('Revolt')}
                    <button
                        class="ur-button warm"
                        disabled={!session.canAct}
                        onclick={() => session.revolt()}>Revolution</button
                    >
                {/if}
                {#if valid.includes('EndStateTurn')}
                    <button
                        class="ur-button plain"
                        disabled={!session.canAct}
                        onclick={() => session.endStateTurn()}>End {kingdomName}’s turn</button
                    >
                {/if}
            </div>
        {/if}
    {:else if machineState === MachineState.AnsweringRequest && gameState.development?.request}
        {@const request = gameState.development.request}
        {#if request.kind === RequestKind.Pump}
            {@render line(
                `${KINGDOMS[request.kingdomId].name} asks to build a pump on your land at ${request.hexId}.`
            )}
        {:else}
            {@render line(
                `${KINGDOMS[request.kingdomId].name} offers ${request.price} SPL to assimilate ${NATIONS[request.nationId].name}.`
            )}
        {/if}
        <div class="row">
            <button
                class="ur-button"
                disabled={!session.canAct}
                onclick={() => session.answerRequest(true)}>Agree</button
            >
            <button
                class="ur-button warm"
                disabled={!session.canAct}
                onclick={() => session.answerRequest(false)}>Refuse</button
            >
        </div>
    {:else if machineState === MachineState.DistributingWater && session.waterPlan}
        {@const plan = session.waterPlan}
        <p class="line">
            <b>{plan.frame.amount}</b> water at {plan.frame.hexId}. Choose the areas to irrigate{plan
                .targets.pumps.length > 0
                ? ', and press a pump once for each unit it lifts on'
                : ''}. Placed {plan.placed} of {plan.frame.amount}.
        </p>
        {#if plan.problem}
            <p class="line problem">{plan.problem}</p>
        {/if}
        <div class="row">
            <button
                class="ur-button"
                disabled={!session.canAct || plan.problem !== undefined}
                onclick={() => session.distributeWater()}>Send the water</button
            >
        </div>
    {:else if machineState === MachineState.ChoosingHarvestUse && session.pendingHarvest}
        {@const harvest = session.pendingHarvest}
        {#if session.tool === Tool.Store}
            {@render line('Choose the waterwork to give up.')}
        {:else}
            {@render line(
                `${KINGDOMS[harvest.kingdomId].name} harvested ${harvest.amount} SPL. Share it among its landowners, or store it in the treasury and give up a waterwork.`
            )}
            <div class="row">
                <button
                    class="ur-button"
                    disabled={!session.canAct}
                    onclick={() => session.useHarvest(false)}>Share it</button
                >
                <button
                    class="ur-button warm"
                    disabled={!session.canAct}
                    onclick={() => session.storeHarvest()}>Store it</button
                >
            </div>
        {/if}
    {/if}
</div>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 14px 12px;
        color: var(--ur-bitumen);
        font-size: 15px;
    }
    .line {
        margin: 0;
        line-height: 1.4;
    }
    .problem {
        color: var(--ur-carnelian);
        font-weight: 600;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }
    .row:empty {
        display: none;
    }
    .spacer {
        flex: 1;
    }
    .what {
        font-weight: 700;
    }
    .offers {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 20px;
    }
    .offer {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    @media (max-width: 639px) {
        .panel {
            padding: 8px 10px;
            font-size: 14px;
        }
    }
</style>
