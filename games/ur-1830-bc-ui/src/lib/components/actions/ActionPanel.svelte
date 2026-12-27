<script lang="ts">
    import {
        CardUse,
        ERA_DEFINITIONS,
        InvasionRisk,
        KINGDOMS,
        MachineState,
        NATIONS,
        RequestKind,
        WaterworkKind,
        landType,
        type NationId
    } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { areaName, areaNames } from '$lib/utils/areas.js'
    import { Tool } from '$lib/model/selection.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import { stateShape } from '$lib/utils/stateShape.js'
    import Amount from './Amount.svelte'
    import AutopassControl from './AutopassControl.svelte'
    import NationDivision from './NationDivision.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const machineState = $derived(gameState.machineState)
    const valid = $derived(session.validActionTypes)
    const money = $derived(session.myPlayerId ? gameState.money(session.myPlayerId) : 0)

    // Amounts the player is weighing up start at their lowest.
    let assimilationPrice = $derived(
        session.assimilating ? session.assimilationRange(session.assimilating).min : 0
    )
    let primogenitureBid = $derived(session.minimumPrimogenitureBid)

    const divisionLine = $derived.by(() => {
        const auction = session.nationAuction
        if (auction)
            return `${NATIONS[auction.nationId].name} goes to the highest bidder among those who offered on it.`
        const treaty = session.treatyNationId
        if (!treaty) return ''
        return `${NATIONS[treaty].name} is the treaty nation: take it at its price, or offer on a later nation. A nation with offers goes to its bidder, or to auction among its bidders, when its turn comes.`
    })

    const kingdomId = $derived(session.turnKingdomId)
    const kingdom = $derived(kingdomId ? gameState.kingdom(kingdomId) : undefined)
    const kingdomName = $derived(kingdomId ? KINGDOMS[kingdomId].name : '')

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

    const BARAHSHUM_LINE = 'Choose the area where Barahshum digs its canal.'

    function digPrompt(start: string): string {
        return session.picks.length < 2 ? start : (session.pathProblem ?? digLine())
    }

    // Sites marked red would bring the Southern Peoples nearer.
    function riskLine(): string {
        const risks = new Set(session.riskySites.values())
        if (risks.size === 0) return ''
        const certain = risks.has(InvasionRisk.Certain)
        const possible = risks.has(InvasionRisk.Possible)
        const what =
            certain && possible
                ? 'make a Southern invasion possible, or certain'
                : certain
                  ? 'end the game with a Southern invasion'
                  : 'make a Southern invasion possible'
        return ` Building in a red area would ${what}.`
    }
</script>

{#snippet line(text: string)}
    <p class="line">{text}</p>
{/snippet}

<!-- What the crew costs and who pays, and while selling, what the land picked raises. -->
{#snippet crewLedger(selling: boolean)}
    {@const payment = session.crewPayment}
    {#if payment}
        {@const proceeds = session.saleProceeds}
        {@const toRaise = payment.shortfall - proceeds}
        <p class="ledger">
            <span class="figure"><small>Crew cost</small> <b>{payment.price}</b></span>
            <span class="figure"><small>Treasury pays</small> <b>{payment.fromTreasury}</b></span>
            <span class="figure"><small>You pay</small> <b>{payment.fromMonarch}</b></span>
            {#if selling}
                {#if session.picks.length > 0}
                    <span class="figure"><small>This sale</small> <b>{proceeds}</b></span>
                {/if}
                {#if toRaise > 0}
                    <span class="figure due"
                        ><small>{proceeds > 0 ? 'Still to raise' : 'To raise'}</small>
                        <b>{toRaise}</b></span
                    >
                {:else}
                    <span class="figure"
                        ><small>You keep</small>
                        <b>{money + proceeds - payment.fromMonarch}</b></span
                    >
                {/if}
            {/if}
        </p>
    {/if}
{/snippet}

{#snippet digButton()}
    <button
        class="ur-button"
        disabled={!session.canAct || session.pathProblem !== undefined}
        onclick={() => session.digCanal()}>Dig</button
    >
{/snippet}

<!-- The end of a settlement turn, at the right of the turn's last row -->
{#snippet settlementEnds()}
    <span class="ends">
        {#if valid.includes('DissolveBarahshum') && session.tool !== Tool.Barahshum}
            <button class="ur-button plain" onclick={() => session.chooseTool(Tool.Barahshum)}
                >Dissolve Barahshum</button
            >
        {/if}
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
    </span>
{/snippet}

<div class="panel">
    {#if session.dividingNations}
        {@render line(divisionLine)}
        <NationDivision />
    {:else if machineState === MachineState.Settlement}
        {@const bidding = valid.includes('BidPrimogeniture')}
        {#if session.tool === Tool.Barahshum}
            {@render line(BARAHSHUM_LINE)}
            {#if !bidding}
                <div class="row">{@render settlementEnds()}</div>
            {/if}
        {:else if session.tool === Tool.Buy && session.target}
            {@const hexId = session.target}
            {@render line(
                session.buyable.includes(hexId)
                    ? `Settle ${areaName(hexId)}: pay for it, or take it free by dissolving Der.`
                    : `Take ${areaName(hexId)} free by dissolving Der?`
            )}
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
                        onclick={() => session.useDer(hexId)}>Take it using Der</button
                    >
                {/if}
                {#if !bidding}{@render settlementEnds()}{/if}
            </div>
        {:else if session.tool === Tool.Sell && session.picks.length > 0}
            {@render line(
                `Sell ${areaNames(session.picks)} for ${session.saleProceeds} SPL. Add more of your ${landType(session.picks[0])} land to sell it together.`
            )}
            <div class="row">
                <button
                    class="ur-button warm"
                    disabled={!session.canAct}
                    onclick={() => session.sellPicked()}>Sell · {session.saleProceeds} SPL</button
                >
                {#if !bidding}{@render settlementEnds()}{/if}
            </div>
        {:else}
            {@render line(
                gameState.settlement?.turn.bought
                    ? session.sellable.length > 0
                        ? 'You may still sell your own land this turn, then end your turn.'
                        : 'You have settled this turn. End your turn.'
                    : bidding
                      ? session.sellable.length > 0
                          ? 'On the map, as you wish: sell land, settle one area, then sell again.'
                          : 'You may settle one area on the map.'
                      : 'Choose an area to settle, or your own land to sell.'
            )}
            {#if !bidding}
                <div class="row">{@render settlementEnds()}</div>
            {/if}
        {/if}
        {#if bidding}
            <!-- Or the turn is a bid instead of play on the map -->
            <div class="row">
                <span class="what">Or bid for primogeniture</span>
                <!-- The amount and its Bid button wrap together -->
                <span class="bid">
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
                </span>
                {@render settlementEnds()}
            </div>
        {/if}
        {#if session.showsAutopass}
            <div class="autopass"><AutopassControl /></div>
        {/if}
    {:else if machineState === MachineState.EriduDigging}
        {@render line(
            digPrompt(
                'Eridu’s diggers may dig a canal for free. Lay it out on the map, from a river or canal.'
            )
        )}
        <div class="row">
            {@render digButton()}
            <button
                class="ur-button plain"
                disabled={!session.canAct}
                onclick={() => session.skipEridu()}>Leave them idle</button
            >
        </div>
    {:else if machineState === MachineState.BarahshumWindow}
        {#if session.tool === Tool.Barahshum}
            {@render line(BARAHSHUM_LINE)}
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
    {:else if machineState === MachineState.StateTurn && kingdom && kingdomId}
        <!-- The state being run, in its colours: its treasury, and the monarch's own purse -->
        {@const shape = stateShape(kingdomId)}
        <header
            class="state-band"
            style:background={StateColor[kingdomId]}
            style:color={StateInk[kingdomId]}
        >
            <svg viewBox={shape.viewBox} class="state-shape" aria-hidden="true">
                <path
                    d={shape.outline}
                    fill="currentColor"
                    stroke="currentColor"
                    stroke-width="10"
                    stroke-linejoin="round"
                ></path>
            </svg>
            <span class="state-name">{kingdomName}</span>
            <span class="spacer"></span>
            <span class="figure"
                ><small>Treasury</small> <span><b>{kingdom.treasury}</b> SPL</span></span
            >
            {#if session.myPlayerId}
                <span class="figure"><small>Your purse</small> <span><b>{money}</b> SPL</span></span
                >
            {/if}
        </header>
        {#if session.forcedToSell}
            {@render line(
                `${kingdomName} has no digging crew and your purse cannot cover your part. Sell land, or let the state fall to revolution.`
            )}
            {@render crewLedger(true)}
            {#if session.picks.length > 0 || valid.includes('Revolt')}
                <div class="row">
                    {#if session.picks.length > 0}
                        <button
                            class="ur-button warm"
                            disabled={!session.canAct}
                            onclick={() => session.sellPicked()}
                            >Sell · {session.saleProceeds} SPL</button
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
            {/if}
        {:else if session.tool === Tool.Dig && session.diggingBudget}
            {@render line(
                digPrompt('Lay out the canal on the map, from a river, canal or reservoir.')
            )}
            <div class="row">{@render digButton()}</div>
        {:else if session.siteKind}
            {@render line(
                session.sites.length > 0
                    ? `Choose where to build the ${session.siteKind === WaterworkKind.Pump ? 'pump' : 'reservoir'}.${riskLine()}`
                    : 'There is nowhere it can be built.'
            )}
        {:else if session.choosingOtherNation}
            {@render line(
                'Assimilate a nation another player controls, if they agree to your offer:'
            )}
            <div class="row">
                {#each session.assimilable.filter( (id) => session.assimilationAnswerer(id) ) as nationId (nationId)}
                    <button
                        class="ur-button plain"
                        disabled={!session.canAct}
                        onclick={() => session.chooseAssimilation(nationId)}
                        >{NATIONS[nationId].name} · {session.nameOf(
                            session.assimilationAnswerer(nationId)
                        )}</button
                    >
                {/each}
            </div>
        {:else if session.assimilating}
            {@const nationId = session.assimilating}
            {@const range = session.assimilationRange(nationId)}
            {@const answerer = session.assimilationAnswerer(nationId)}
            {@const nation = gameState.nation(nationId)}
            {@const payee = nation.ownerKingdomId
                ? KINGDOMS[nation.ownerKingdomId].name
                : nation.ownerPlayerId
                  ? session.nameOf(nation.ownerPlayerId)
                  : undefined}
            {@render line(
                `Assimilate ${NATIONS[nationId].name} for ${range.min} to ${range.max} SPL from ${kingdomName}’s treasury${payee ? `, paid to ${payee}` : ''}${answerer ? `, if they agree to your offer` : ''}.`
            )}
            <div class="row">
                <Amount
                    label="Price for {NATIONS[nationId].name}"
                    bind:value={assimilationPrice}
                    min={range.min}
                    max={Math.min(range.max, kingdom.treasury)}
                />
                <button
                    class="ur-button warm"
                    disabled={!session.canAct || assimilationPrice > kingdom.treasury}
                    onclick={() => session.proposeAssimilation(nationId, assimilationPrice)}
                    >{answerer ? 'Offer' : 'Assimilate'}</button
                >
            </div>
        {:else if session.tool === Tool.Calah}
            {@render line(
                'Dissolve Calah for a free waterwork of this era, in Calah’s hills or next to them:'
            )}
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
                {#if session.crewPayment && session.crewPayment.fromMonarch > 0}
                    {@render crewLedger(false)}
                {/if}
            {/if}
            <div class="row tools">
                {#if valid.includes('DigCanal')}
                    {#each session.idleCrews as crew (crew.id)}
                        <button class="ur-button" onclick={() => session.chooseCrew(crew.id)}
                            >Dig {ERA_DEFINITIONS[crew.era].crew.label}</button
                        >
                    {/each}
                {/if}
                {#if valid.includes('BuyCard')}
                    {#each [CardUse.Reservoir, CardUse.Pump, CardUse.Crew] as use (use)}
                        {#if !session.needsCrew || use === CardUse.Crew}
                            <button
                                class="ur-button {use === CardUse.Crew ? 'warm' : ''}"
                                disabled={!session.canAct || !session.canAffordCard(use)}
                                onclick={() => session.chooseCard(use)}
                                >{USE_NAME[use]} · {session.cardPrice(use)}</button
                            >
                        {/if}
                    {/each}
                {/if}
                {#if valid.includes('DissolveCalah')}
                    <button class="ur-button plain" onclick={() => session.chooseTool(Tool.Calah)}
                        >Dissolve Calah</button
                    >
                {/if}
                {#if session.assimilable.length > 0 && valid.includes('ProposeAssimilation')}
                    <!-- The state's monarch's own nations at once; other players' behind a press -->
                    {@const others = session.assimilable.filter((id) =>
                        session.assimilationAnswerer(id)
                    )}
                    {#each session.assimilable.filter((id) => !session.assimilationAnswerer(id)) as nationId (nationId)}
                        <button
                            class="ur-button plain"
                            disabled={!session.canAct}
                            onclick={() => session.chooseAssimilation(nationId)}
                            >Assimilate {NATIONS[nationId].name}</button
                        >
                    {/each}
                    {#if others.length > 0}
                        <button
                            class="ur-button plain"
                            disabled={!session.canAct}
                            onclick={() => session.chooseTool(Tool.Assimilate)}
                            >{others.length < session.assimilable.length
                                ? 'Other nations…'
                                : 'Assimilate…'}</button
                        >
                    {/if}
                {/if}
                <!-- At the right of the line, and still at the right when they wrap below -->
                <span class="ends">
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
                </span>
            </div>
        {/if}
    {:else if machineState === MachineState.AnsweringRequest && gameState.development?.request}
        {@const request = gameState.development.request}
        {#if request.kind === RequestKind.Pump}
            {@render line(
                `${KINGDOMS[request.kingdomId].name} asks to build a pump on your land: ${areaName(request.hexId)}.`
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
            <b>{plan.frame.amount}</b> water at {areaName(plan.frame.hexId)}.{plan.targets.own
                ? ' The pump waters its own land first.'
                : ''} Choose the areas to irrigate{plan.targets.pumps.length > 0
                ? ', and press a pump once for each unit it lifts on'
                : ''}. Placed {plan.placed} of {plan.usable}.{plan.usable < plan.frame.amount
                ? ` Only ${plan.usable} can be used; the rest ${plan.frame.parentId === undefined ? 'flows on down the river' : 'goes back'}.`
                : ''}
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
    .ends {
        display: flex;
        gap: 8px;
        margin-left: auto;
    }
    .ends:empty {
        display: none;
    }
    .what {
        font-weight: 700;
    }
    .bid {
        display: flex;
        gap: 8px;
        align-items: stretch;
    }
    .autopass {
        padding-top: 8px;
        border-top: 1px solid color-mix(in srgb, var(--ur-bitumen) 25%, transparent);
    }
    /* The state's band across the top of the panel, edge to edge. */
    .state-band {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 14px;
        margin: -10px -14px 2px;
        padding: 7px 14px;
        border-bottom: 1px solid rgba(28, 18, 12, 0.55);
        /* The action area's rounding, inside its 2px border. */
        border-radius: 6px 6px 0 0;
    }
    .state-shape {
        flex: none;
        width: 24px;
        height: 24px;
        margin-right: -4px;
    }
    .state-name {
        font-family: 'Ur Cinzel', serif;
        font-size: 17px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
    }
    .figure {
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .figure small {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        opacity: 0.8;
    }
    .figure b {
        font-size: 17px;
    }
    .ledger {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 18px;
        margin: 0;
    }
    .due {
        color: var(--ur-carnelian);
    }

    @media (max-width: 639px) {
        .panel {
            padding: 8px 10px;
            font-size: 14px;
        }
        /* One line on a phone: each figure's label stacks over its amount. */
        .state-band {
            flex-wrap: nowrap;
            margin: -8px -10px 2px;
            padding: 5px 10px;
        }
        .state-name {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .state-band .figure {
            display: inline-flex;
            flex-direction: column;
            align-items: flex-end;
            line-height: 1.05;
        }
        .state-band .figure small {
            font-size: 10px;
        }
    }
</style>
