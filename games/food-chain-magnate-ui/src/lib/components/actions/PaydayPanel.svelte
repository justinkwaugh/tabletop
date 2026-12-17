<script lang="ts">
    import {
        GOOD_NAMES,
        drawsSalary,
        goodsTotal,
        keepsUnpaidStaff,
        salariesPaid,
        salaryOf
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { GOOD_STICKER_ART } from '$lib/utils/art.js'
    import { cardName, money } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const me = $derived(session.me)
    const fired = $derived(new Set(session.fired))
    const salaried = $derived(
        (me?.employees ?? [])
            .filter((employee) => me !== undefined && drawsSalary(me, employee))
            .map((employee) => ({ employee, busy: gameState.isBusy(employee.id) }))
    )
    const unpaid = $derived((me?.employees ?? []).length - salaried.length)
    const bill = $derived(session.bill)
    const salary = $derived(me ? salaryOf(me) : 0)
    const tokens = $derived(session.payTokens)
    const inKind = $derived(goodsTotal(session.paidInKind))
    const paid = $derived(me && bill ? salariesPaid(me, bill) : 0)
    const short = $derived(me && bill && keepsUnpaidStaff(me) ? bill.due - paid : 0)
</script>

<div class="fc-panel">
    <p class="fc-prompt">Choose staff to let go before paying salaries.</p>
    <div class="cards">
        {#each salaried as entry (entry.employee.id)}
            <StaffCard
                card={entry.employee.type}
                struck={fired.has(entry.employee.id)}
                note={entry.busy ? 'On a campaign' : undefined}
                label={fired.has(entry.employee.id)
                    ? `Keep the ${cardName(entry.employee.type)}`
                    : `Let the ${cardName(entry.employee.type)} go`}
                disabled={!session.canAct}
                onpress={() => session.toggleFired(entry.employee.id)}
            />
        {/each}
    </div>
    {#if unpaid > 0}
        <p class="fc-soft rest">
            {unpaid === 1 ? 'One other employee draws' : `${unpaid} other employees draw`} no salary.
        </p>
    {/if}
    {#if tokens.length > 0}
        <div class="kind">
            <h3 class="fc-label">
                Pay with food or drink
                <span class="fc-soft plain">one for each salary</span>
            </h3>
            <div class="items">
                {#each tokens as token (`${token.good}:${token.index}`)}
                    <button
                        type="button"
                        class="item"
                        class:paying={token.paying}
                        aria-pressed={token.paying}
                        aria-label="{token.paying ? 'Keep' : 'Pay a salary with'} a {GOOD_NAMES[
                            token.good
                        ]}"
                        disabled={!session.canAct}
                        onclick={() => session.payWith(token.good, token.index)}
                    >
                        <img src={GOOD_STICKER_ART[token.good]} alt="" draggable="false" />
                    </button>
                {/each}
            </div>
        </div>
    {/if}
    {#if session.paydayProblem}
        <p class="fc-warn problem">{session.paydayProblem}. You have {money(me?.cash ?? 0)}.</p>
    {/if}
    {#if short > 0}
        <p class="short">
            <strong>You are {money(short)} short.</strong> With your “First trainer used” milestone
            no one has to be let go: you pay {paid > 0 ? `the ${money(paid)} you have` : 'nothing'}.
        </p>
    {/if}
    {#if bill}
        <div class="fc-row bill">
            <span class="figure">
                <span class="fc-label">Salaries</span>
                <span class="amount"
                    >{bill.salaried - bill.inKind} × {money(salary)} = {money(bill.gross)}</span
                >
            </span>
            {#if inKind > 0}
                <span class="figure">
                    <span class="fc-label">In kind</span>
                    <span class="amount">{bill.inKind}</span>
                </span>
            {/if}
            {#if bill.discount > 0}
                <span class="figure">
                    <span class="fc-label">Discount</span>
                    <span class="amount">{money(-bill.discount)}</span>
                </span>
            {/if}
            {#if short > 0}
                <span class="figure">
                    <span class="fc-label">Short</span>
                    <span class="amount">{money(-short)}</span>
                </span>
            {/if}
            <button
                type="button"
                class="fc-button"
                disabled={!session.canAct || session.paydayProblem !== undefined}
                onclick={() => session.paySalaries()}>Pay {money(bill.due - short)}</button
            >
        </div>
    {/if}
</div>

<style>
    .problem,
    .short,
    .rest {
        margin: 0;
        font-size: 14px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 9px 8px;
        --staff-width: 62px;
    }
    .kind {
        align-self: flex-start;
        max-width: 100%;
        padding: 7px 9px 5px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 9px;
        background: #fdf6e3;
    }
    h3 {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 2px 8px;
        margin: 0 2px 3px;
    }
    .plain {
        font-family: inherit;
        font-size: 13px;
        font-weight: 400;
        letter-spacing: 0;
        text-transform: none;
    }
    .items {
        display: flex;
        flex-wrap: wrap;
    }
    .item {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        padding: 0;
        border: 2px solid transparent;
        border-radius: 8px;
        background: none;
        cursor: pointer;
    }
    .item img {
        max-width: 36px;
        max-height: 36px;
    }
    .item.paying {
        border-color: var(--fc-ink);
        background: var(--fc-mustard);
    }
    .item:disabled {
        cursor: default;
    }
    .bill {
        gap: 8px 22px;
        padding-top: 9px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .figure {
        display: flex;
        align-items: baseline;
        gap: 7px;
    }
    .amount {
        font-family: var(--fc-caps);
        font-size: 19px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
    }
</style>
