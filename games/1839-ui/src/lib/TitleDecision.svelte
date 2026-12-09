<script lang="ts">
    import { placeReference } from '@tabletop/18xx'
    import { CompanyToken, PlaceText } from '@tabletop/18xx-ui'
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
    const money = $derived(session.presentation.money)
    const locked = $derived(!session.canChooseAction)
</script>

{#snippet token(companyId: string, size = 24)}
    <CompanyToken appearance={session.mapView.stations[companyId]} {size} />
{/snippet}

{#snippet lead(companyId: string, text: string)}
    <span class="lead">{@render token(companyId)}<span><PlaceText {text} /></span></span>
{/snippet}

{#if session.home}
    {@const home = session.home}
    <section class="title-panel" aria-label="Home station">
        {@render lead(
            home.companyId,
            session.canPlaceHome
                ? `Place ${session.actionCompanyName(home.companyId)}’s home station on a highlighted hex.`
                : `${session.actionCompanyName(home.companyId)} places its home stations.`
        )}
        {#if session.canPlaceHome}
            <div class="choices">
                {#each session.homePositions as position (`${position.locationId}:${position.nodeId}:${position.slot}`)}
                    <button
                        class="choice"
                        disabled={locked}
                        onclick={() => void session.placeHome(position)}
                        >{session.positionName(position)}</button
                    >
                {/each}
            </div>
        {/if}
    </section>
{:else if session.nationalization}
    {@const decision = session.nationalization}
    {@const name = session.actionCompanyName(decision.companyId)}
    <section class="title-panel" aria-label="Nationalization">
        {#if !session.canNationalize}
            {@render lead(
                decision.companyId,
                `${session.getPlayerName(decision.playerId)} may nationalize ${name}.`
            )}
        {:else}
            {@render lead(decision.companyId, `Keep or nationalize ${name}?`)}
            <p class="note">
                Nationalizing it gives up its treasury, trains and shares without payment, and
                government stations take its places. You then cannot start a company in the next
                stock round.
            </p>
            <div class="choices">
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.decideNationalization(false)}>Keep</button
                >
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.decideNationalization(true)}>Nationalize</button
                >
            </div>
        {/if}
    </section>
{:else if session.conversion}
    {@const conversion = session.conversion}
    <section class="title-panel" aria-label="New local">
        {#if !session.canTakeLocal}
            <span
                >{session.getPlayerName(conversion.playerId)} takes 40% of a local for {session.actionCompanyName(
                    conversion.privateId
                )}.</span
            >
        {:else}
            <span
                >{session.actionCompanyName(conversion.privateId)} closed: take 40% of a local, parred
                at {money(25)}.</span
            >
            <div class="choices" role="group" aria-label="Local">
                {#each session.unparredLocals as companyId (companyId)}
                    <button
                        class="choice"
                        disabled={locked}
                        aria-pressed={session.chosenLocal === companyId}
                        onclick={() => session.chooseLocal(companyId)}
                        >{@render token(companyId, 22)}{session.companyInitials(companyId)}</button
                    >
                {/each}
            </div>
            {#if session.chosenLocal}
                <p class="note">
                    {#if session.firstLocalHome}Home at <PlaceText
                            text={placeReference(session.firstLocalHome)}
                        />. Choose another highlighted hex on the map for the second.
                    {:else}Choose two highlighted hexes on the map for its homes, only one of them a
                        big city or an OO hex.{/if}
                </p>
            {/if}
        {/if}
    </section>
{:else if session.stationProposal && session.proposalPlaces}
    {@const proposal = session.stationProposal}
    {@const places = session.proposalPlaces}
    <section class="title-panel" aria-label="Station proposal">
        {@render lead(
            proposal.companyId,
            `${session.getPlayerName(proposal.playerId)} proposes ${
                proposal.kind === 'swap'
                    ? `swapping ${session.actionCompanyName(proposal.companyId)}’s station in ${placeReference(places.from.locationId)} with ${places.otherCompanyId ? session.actionCompanyName(places.otherCompanyId) : ''}’s in ${placeReference(places.to.locationId)}.`
                    : `moving ${session.actionCompanyName(proposal.companyId)}’s station from ${placeReference(places.from.locationId)} to ${placeReference(places.to.locationId)} with the Kabinet-Rochussen.`
            }`
        )}
        {#if session.canAnswerStation}
            <div class="choices">
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.answerStation(true)}>Agree</button
                >
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.answerStation(false)}>Refuse</button
                >
            </div>
        {/if}
    </section>
{:else if session.doubled}
    {@const pending = session.doubled}
    <section class="title-panel" aria-label="Station return">
        {@render lead(
            pending.companyId,
            `${session.actionCompanyName(pending.companyId)} has two stations in ${placeReference(pending.locationId)}: one returns to its charter, a government station taking its place.`
        )}
        {#if session.canReturnStation}
            <div class="choices">
                {#each pending.stationIds as stationId (stationId)}
                    <button
                        class="choice"
                        disabled={locked}
                        onclick={() => void session.returnDoubled(stationId)}
                        >Return the one in {session.stationName(stationId)}</button
                    >
                {/each}
            </div>
        {/if}
    </section>
{:else if session.trainGift}
    {@const gift = session.trainGift}
    <section class="title-panel" aria-label="Train gift">
        {@render lead(
            gift.companyId,
            `${session.getPlayerName(gift.playerId)} offers ${session.actionCompanyName(gift.companyId)} Diepenbrock’s R4 train.`
        )}
        {#if session.canAnswerTrain}
            <div class="choices">
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.answerTrain(true)}>Take it</button
                >
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.answerTrain(false)}>Decline</button
                >
            </div>
        {/if}
    </section>
{:else if session.fee}
    {@const fee = session.fee}
    {@const name = session.actionCompanyName(fee.companyId)}
    {@const short = session.shortfall?.amount}
    {@const sales = short ? session.treasurySales : []}
    <!-- The situation first, then every way to pay it: the company's sales, then its director. -->
    <section class="title-panel" aria-label="Company fee">
        {@render lead(
            fee.companyId,
            `${name} must pay ${money(fee.amount)} for its ${fee.kind === 'homes' ? 'home stations' : 'first train'}${
                short
                    ? `, ${money(short)} more than it has. ${sales.length ? 'It may sell treasury shares first; its director pays what is left.' : 'Its director pays the rest.'}`
                    : '.'
            }`
        )}
        {#if session.canPayFee}
            <div class="choices">
                {#each sales as sale (sale.sales[0].shares)}
                    <button
                        class="choice"
                        disabled={!session.canChooseAction}
                        onclick={() => void session.sellTreasury(sale)}
                        >Sell {sale.sales[0].shares}
                        {sale.sales[0].shares === 1 ? 'share' : 'shares'} for {money(
                            sale.proceeds
                        )}</button
                    >
                {/each}
                <button class="choice" disabled={locked} onclick={() => void session.payFee()}
                    >{short ? `Pay ${money(short)} yourself` : 'Pay'}</button
                >
            </div>
        {/if}
    </section>
{/if}
