<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import {
        CEO,
        milestoneDefinition,
        isServeDinner,
        type MilestoneId
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CAMPAIGN_ART, MILESTONE_ART } from '$lib/utils/art.js'
    import { capitalised } from '$lib/utils/describe.js'
    import { milestoneFill } from '$lib/utils/milestoneNews.js'
    import { money } from '$lib/utils/staff.js'
    import {
        campaignPlaced,
        campaignRows,
        chartGroups,
        consequences,
        dinnerTable,
        entryActions,
        entryMilestones,
        frozenGoods,
        historyLine,
        leavingMilestones,
        lineCards,
        milestonesBelow,
        milestonesOf,
        paydayRow,
        preservedRows,
        productionNote,
        thrownAway,
        type BlockEntry,
        type GoodsItem
    } from '$lib/utils/history.js'
    import GoodIcon from '../GoodIcon.svelte'
    import StaffCard from '../staff/StaffCard.svelte'
    import CardRow from './CardRow.svelte'
    import ChainBand from './ChainBand.svelte'
    import ChainTag from './ChainTag.svelte'
    import MilestoneChip from './MilestoneChip.svelte'

    let { entry, inTurn = false }: { entry: BlockEntry; inTurn?: boolean } = $props()

    const session = getGameSession()
    const nameOf = (playerId: string) => session.nameOf(playerId)
    const actions = $derived(entryActions(entry))
    const shown = $derived(actions.some((action) => action.id === session.historyStep?.id))
</script>

{#snippet goods(items: GoodsItem[], sticker: boolean)}
    <span class="goods">
        {#each items as item (item.good)}
            <GoodIcon good={item.good} size={sticker ? 26 : 22} count={item.count} {sticker} />
        {/each}
    </span>
{/snippet}

{#snippet tile(number: number)}
    <span class="tile" title="Campaign No. {number}">
        <img src={CAMPAIGN_ART[number]} alt="" draggable="false" />
        <span class="number fc-caps">No. {number}</span>
    </span>
{/snippet}

{#snippet milestoneList(list: { milestone: MilestoneId }[], label: string)}
    {#if list.length > 0}
        <span class="leaving">
            <span class="label">{label}</span>
            {#each list as { milestone } (milestone)}
                <span class="gone" title={milestoneDefinition(milestone).name}>
                    <img
                        src={MILESTONE_ART[milestone]}
                        style:background={milestoneFill(milestone)}
                        alt=""
                        draggable="false"
                    />
                    <span>{milestoneDefinition(milestone).name}</span>
                </span>
            {/each}
        </span>
    {/if}
{/snippet}

{#snippet actionLine(action: GameAction)}
    {@const told = historyLine(action)}
    {@const cards = inTurn ? lineCards(action) : undefined}
    {@const campaign = campaignPlaced(action)}
    {@const frozen = frozenGoods(action)}
    {@const payday = paydayRow(action)}
    {#if told}
        <div class="said" class:hang={!inTurn && told.playerId !== undefined}>
            {#if cards}<CardRow cards={cards.cards} />{/if}
            {#if inTurn && campaign}
                <span class="phrase">placed</span>
                {@render tile(campaign.tile)}
                {#each campaign.goods as good (good)}<GoodIcon {good} size={22} />{/each}
                <span class="phrase fc-caps runs"
                    >{campaign.turns === undefined
                        ? 'for good'
                        : `${campaign.turns} ${campaign.turns === 1 ? 'turn' : 'turns'}`}</span
                >
            {:else if frozen}
                {#if told.playerId}<ChainTag playerId={told.playerId} />{/if}
                <span class="phrase">froze</span>
                {#if frozen.kept.length > 0}{@render goods(frozen.kept, true)}{:else}<span
                        class="phrase">nothing</span
                    >{/if}
            {:else if payday && told.playerId}
                <ChainTag playerId={told.playerId} />
                {#if payday.text}<span class="phrase">{payday.text}</span>{/if}
                {#if payday.inKind.length > 0}
                    <span class="phrase">{payday.text ? 'and paid' : 'paid'}</span>
                    {@render goods(payday.inKind, true)}
                    <span class="phrase">in kind</span>
                {/if}
                {#if payday.fired.length > 0}
                    <span class="phrase"
                        >{payday.text || payday.inKind.length > 0 ? 'and let go' : 'let go'}</span
                    >
                    <CardRow cards={payday.fired} />
                {:else if !payday.text && payday.inKind.length === 0}
                    <span class="phrase">had no salaries to pay</span>
                {/if}
            {:else if inTurn}
                <span class="phrase">{capitalised(told.text)}</span>
            {:else if told.playerId}
                <ChainTag playerId={told.playerId} />
                <span class="phrase">{told.text}</span>
            {:else}
                <span class="phrase">{told.text}</span>
            {/if}
        </div>
        {#if frozen && frozen.thrown.length > 0}
            <div class="said under">
                <span class="phrase">threw away</span>
                {@render goods(frozen.thrown, true)}
            </div>
        {/if}
    {/if}

    {#each chartGroups(action) as chart (chart.playerIds[0])}
        {@const reached = chart.playerIds.flatMap((id) => milestonesOf(action, id))}
        <div class="chart">
            <ChainBand playerIds={chart.playerIds} small />
            <div class="chart-cards">
                {#each chart.working as group (group.type)}
                    <StaffCard
                        card={group.type}
                        count={group.count}
                        asPrinted
                        onpress={() => (session.shownCard = group.type)}
                    />
                {:else}
                    <StaffCard card={CEO} asPrinted onpress={() => (session.shownCard = CEO)} />
                {/each}
            </div>
            {#if reached.length > 0}
                <div class="chart-milestones">
                    {#each reached as gain (gain.milestone)}
                        <MilestoneChip reached={gain} />
                    {/each}
                </div>
            {/if}
        </div>
    {/each}

    {@const dinner = dinnerTable(action)}
    {#each dinner.earners as row (row.playerId)}
        <div class="row">
            <div class="said hang">
                <ChainTag playerId={row.playerId} />
                <span class="phrase">earned <b class="sum">{money(row.total)}</b></span>
                {#if row.parts.length > 0}<span class="parts">{row.parts.join(' · ')}</span>{/if}
            </div>
            {#each milestonesOf(action, row.playerId) as reached (reached.milestone)}
                <MilestoneChip {reached} />
            {/each}
        </div>
    {/each}
    {#if dinner.emptyHanded.length > 0}
        <div class="row said">
            <span class="phrase">Earned nothing:</span>
            {#each dinner.emptyHanded as playerId (playerId)}<ChainTag
                    {playerId}
                    named={false}
                />{/each}
        </div>
    {/if}

    {@const runs = campaignRows(action)}
    {@const idle = runs.filter((run) => run.houses.length === 0)}
    {#each runs.filter((run) => run.houses.length > 0) as run, index (`${run.tile}/${index}`)}
        <div class="row said campaign">
            <ChainTag playerId={run.playerId} named={false} />
            {@render tile(run.tile)}
            {#each run.goods as good (good)}<GoodIcon {good} size={22} sticker />{/each}
            <span class="phrase">→ {run.houses.join(', ')}</span>
            {#if run.income > 0}<b class="sum">+{money(run.income)}</b>{/if}
            {#if run.ended}<span class="ended fc-caps">ended</span>{/if}
        </div>
    {/each}
    {#if idle.length > 0}
        <div class="row campaign">
            <span class="phrase">Reached nobody</span>
            <div class="idle-list">
                {#each idle as run, index (`${run.tile}/${index}`)}
                    <span class="idle">
                        <ChainTag playerId={run.playerId} named={false} />
                        {@render tile(run.tile)}
                        {#each run.goods as good (good)}<GoodIcon {good} size={18} sticker />{/each}
                        {#if run.ended}<span class="ended fc-caps">ended</span>{/if}
                    </span>
                {/each}
            </div>
        </div>
    {/if}

    {#each thrownAway(action) as row (row.playerId)}
        <div class="row">
            <div class="said hang">
                <ChainTag playerId={row.playerId} />
                <span class="phrase">threw away</span>
                {@render goods(row.goods, true)}
            </div>
            {#each milestonesOf(action, row.playerId) as reached (reached.milestone)}
                <MilestoneChip {reached} />
            {/each}
        </div>
    {/each}

    {#each preservedRows(action) as row (row.playerId)}
        <div class="row">
            <div class="said hang">
                <ChainTag playerId={row.playerId} />
                <span class="phrase">made</span>
                {@render goods(row.goods, true)}
            </div>
            {#each milestonesOf(action, row.playerId) as reached (reached.milestone)}
                <MilestoneChip {reached} />
            {/each}
        </div>
    {/each}

    {#each consequences(action, nameOf) as detail (detail)}
        <span class="detail">{detail}</span>
    {/each}

    {@const leaving = leavingMilestones(action)}
    {@render milestoneList(
        leaving.removed.map((milestone) => ({ milestone })),
        'Not reached in time'
    )}
    {@render milestoneList(
        leaving.closed.map((milestone) => ({ milestone })),
        'No longer available'
    )}

    {#each milestonesBelow(action) as reached (`${reached.playerId}/${reached.milestone}`)}
        <MilestoneChip {reached} named={!inTurn && reached.playerId !== told?.playerId} />
    {/each}

    {#if isServeDinner(action) && (action.metadata?.sales.length ?? 0) > 0}
        <button
            type="button"
            class="bills fc-caps"
            onclick={() => (session.shownDinner = action.id)}>See the bills</button
        >
    {/if}
{/snippet}

<div class="line" class:shown class:in-turn={inTurn}>
    {#if 'action' in entry}
        {@render actionLine(entry.action)}
    {:else if 'together' in entry}
        <div class="said hang">
            <span class="chains">
                {#each entry.together.playerIds as id (id)}<ChainTag
                        playerId={id}
                        named={false}
                    />{/each}
            </span>
            <span class="phrase">{entry.together.text}</span>
        </div>
    {:else if 'hires' in entry}
        <div class="said">
            <span class="phrase">Hired</span>
            <CardRow cards={entry.hires.cards} />
        </div>
    {:else if 'training' in entry}
        <div class="said">
            <span class="phrase">Trained</span>
            <CardRow steps={entry.training.steps} />
        </div>
    {:else}
        {@const note = productionNote(entry.production)}
        <div class="said">
            {#if entry.production.cards.length > 0}
                <CardRow cards={entry.production.cards} />
                <span class="phrase">produced</span>
            {:else}
                <span class="phrase">Produced</span>
            {/if}
            {#each entry.production.goods as item (item.good)}
                <GoodIcon good={item.good} size={22} count={item.count} />
            {:else}
                <span class="phrase">nothing</span>
            {/each}
        </div>
        {#if note}<span class="detail">{note}</span>{/if}
    {/if}
    {#if !('action' in entry)}
        {#each entryMilestones(entry) as reached (`${reached.playerId}/${reached.milestone}`)}
            <MilestoneChip {reached} />
        {/each}
    {/if}
</div>

<style>
    .line {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 3px 6px;
        border-radius: 4px;
        line-height: 1.35;
    }
    .line.in-turn {
        padding: 3px 9px;
        border-radius: 0;
    }
    .line.shown {
        background: var(--fc-mustard);
        color: var(--fc-ink);
    }
    .said {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 7px;
    }
    .chains {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 3px;
    }
    .hang {
        padding-left: 27px;
    }
    .hang > :global(:first-child) {
        margin-left: -27px;
    }
    .goods {
        display: inline-flex;
        align-items: center;
        gap: 7px;
    }
    .row {
        padding: 2px 0;
    }
    .idle-list {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 2px;
    }
    .under {
        padding-left: 27px;
    }
    .row + .row {
        border-top: 1px dashed color-mix(in srgb, currentColor 22%, transparent);
    }
    .sum {
        font-family: var(--fc-caps);
        font-size: 15px;
    }
    .parts {
        font-size: 12px;
        opacity: 0.8;
    }
    .detail {
        padding-left: 4px;
        font-size: 12.5px;
        opacity: 0.82;
    }
    .tile {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
    }
    .tile img {
        display: block;
        max-width: 72px;
        max-height: 34px;
        border: 1.2px solid var(--fc-ink);
        border-radius: 3px;
    }
    .number {
        font-size: 10px;
        line-height: 1;
    }
    .runs,
    .ended {
        font-size: 11.5px;
        letter-spacing: 0.03em;
    }
    .ended {
        padding: 1px 6px;
        border: 1.2px solid currentColor;
        border-radius: 999px;
    }
    .idle {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 6px 2px 2px;
        border: 1.2px solid color-mix(in srgb, currentColor 35%, transparent);
        border-radius: 6px;
    }
    .campaign .phrase {
        font-size: 13px;
    }
    .leaving {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
        padding: 3px 0 2px 4px;
        font-size: 12px;
    }
    .label {
        opacity: 0.82;
    }
    .gone {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 7px 1px 2px;
        border: 1.2px solid color-mix(in srgb, currentColor 40%, transparent);
        border-radius: 5px;
        line-height: 1.15;
    }
    .gone img {
        width: 26px;
        border: 1px solid var(--fc-ink);
        border-radius: 2px;
    }
    .chart {
        margin: 3px 0 1px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 7px;
        background: var(--fc-paper);
        color: var(--fc-ink);
        overflow: hidden;
    }
    .chart-cards {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 8px 5px;
        padding: 6px 6px 5px;
        overflow-wrap: normal;
        --staff-width: 46px;
        --staff-name-height: 22px;
        --staff-name-size: 9.5px;
    }
    .chart-milestones {
        padding: 0 6px 5px;
    }
    .bills {
        align-self: flex-start;
        margin: 3px 0 2px 4px;
        padding: 2px 10px;
        border: 1.5px solid currentColor;
        border-radius: 999px;
        background: none;
        color: inherit;
        font-size: 12.5px;
        cursor: pointer;
    }
</style>
