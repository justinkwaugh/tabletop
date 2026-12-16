<script lang="ts">
    import {
        CEO,
        FREEZER_SIZE,
        GOODS,
        GOOD_NAMES,
        MilestoneId,
        hasDriveIn,
        isManager,
        structureFit,
        RESTAURANTS_PER_PLAYER,
        milestoneDefinition,
        restaurantsLeft
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { MILESTONE_ART, RESERVE_ART } from '$lib/utils/art.js'
    import {
        MILESTONE_BRIEFS,
        MILESTONE_CHIP_NAMES,
        milestoneFill
    } from '$lib/utils/milestoneNews.js'
    import {
        campaignNote,
        cardName,
        groupStaff,
        money,
        newHiresNote,
        priceText,
        spanText
    } from '$lib/utils/staff.js'
    import { priceNotes, workdayOf } from '$lib/utils/today.js'
    import GoodIcon from '../GoodIcon.svelte'
    import Snowflake from '../Snowflake.svelte'
    import StaffCard from '../staff/StaffCard.svelte'

    let { playerId, brief = false }: { playerId: string; brief?: boolean } = $props()

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const player = $derived(gameState.getPlayerState(playerId))
    const chain = $derived(session.chain(playerId))
    const open = $derived(session.structuresOpen)

    const workers = $derived(player.workers())
    const managers = $derived(groupStaff(workers.filter((employee) => isManager(employee.type))))
    const staff = $derived(groupStaff(workers.filter((employee) => !isManager(employee.type))))
    const busy = $derived(
        player.employees
            .filter((employee) => gameState.isBusy(employee.id))
            .map((employee) => ({ employee, campaign: gameState.campaignOf(employee.id) }))
    )
    const beach = $derived(
        groupStaff(
            player.employees.filter(
                (employee) => !player.isWorking(employee.id) && !gameState.isBusy(employee.id)
            )
        )
    )
    const openSlots = $derived(session.openSlotsOf(playerId))
    const fit = $derived(
        structureFit(
            workers.map((employee) => employee.type),
            gameState.ceoSlots
        )
    )
    const emptySlots = $derived(Math.max(0, fit.slots - workers.length))
    const unfolded = $derived(session.checkUnfolded(playerId))
    const resting = $derived(beach.reduce((total, group) => total + group.employees.length, 0))
    // Those away on a campaign are neither at work nor on the beach.
    const staffed = $derived(
        [
            open
                ? `${workers.length} at work · ${resting} on the beach`
                : `${resting} staff · today’s workers hidden`,
            ...(busy.length > 0 ? [`${busy.length} marketing`] : [])
        ].join(' · ')
    )
    const bankrupt = $derived(gameState.bankrupt.includes(playerId))
    const active = $derived(gameState.activePlayerIds.includes(playerId))
    const driveIn = $derived(open && hasDriveIn(gameState, playerId))

    const price = $derived(session.priceOf(playerId))
    const notes = $derived(open ? priceNotes(player) : [])
    const waiting = $derived(session.waitressesOf(playerId))
    const workday = $derived(workdayOf(gameState, playerId))
    const left = $derived(restaurantsLeft(gameState, playerId))
    const stocked = $derived(GOODS.filter((good) => player.goods[good] > 0))
    const freezer = $derived(player.has(MilestoneId.FirstToThrowAway))
    const making = $derived(session.makingOf(playerId))
    const capacity = $derived(making && 'capacity' in making ? making.capacity : undefined)
    const sure = $derived(GOODS.filter((good) => (capacity?.sure[good] ?? 0) > 0))
    const choices = $derived(capacity?.choices ?? [])
    const atMost = $derived(
        making === undefined
            ? undefined
            : 'atMost' in making
              ? making.atMost
              : making.capacity.trips
    )
    const most = $derived(GOODS.filter((good) => (atMost?.[good] ?? 0) > 0))

    // The fold line is the control a keyboard reaches; a press on a staff card is that card's own.
    function pressed(event: MouseEvent) {
        if (event.target instanceof Element && event.target.closest('button')) return
        session.toggleCheck(playerId)
    }
</script>

{#snippet tilesLeft()}
    {@const text = `${left} of ${RESTAURANTS_PER_PLAYER} restaurants left to place`}
    <span class="left" role="img" aria-label={text} title={text}>
        {#each { length: RESTAURANTS_PER_PLAYER }, index (index)}
            {#if index < left}
                <img class="tile" src={chain.art.open} alt="" draggable="false" />
            {:else}
                <span class="tile placed"></span>
            {/if}
        {/each}
    </span>
{/snippet}

{#snippet stockLine()}
    <h4 class="fc-label">Stock</h4>
    {#each stocked as good (good)}
        <span class="shelf">
            <GoodIcon {good} size={20} />
            <b class="held fc-caps">{player.goods[good]}</b>
        </span>
    {:else}
        <span class="fc-soft quiet">Nothing</span>
    {/each}
    {#if freezer}
        <span class="freezer" title="Keeps up to {FREEZER_SIZE} food and drink between turns">
            <Snowflake />
            Freezer
        </span>
    {/if}
{/snippet}

{#snippet makingLine()}
    <h4 class="fc-label">
        {capacity ? 'Can make' : 'Could make'}
        <span class="upto">up to</span>
    </h4>
    <span class="run">
        {#each sure as good (good)}
            <span class="shelf">
                <GoodIcon {good} size={20} />
                <b class="more fc-caps">{capacity?.sure[good]}</b>
            </span>
        {/each}
        {#each choices as choice (choice.goods.join())}
            <span class="shelf either">
                {#each choice.goods as good, index (good)}
                    {#if index > 0}<span class="slash">/</span>{/if}
                    <GoodIcon {good} size={20} />
                {/each}
                <b class="more fc-caps">{choice.amount}</b>
            </span>
        {/each}
        {#each most as good (good)}
            <span class="shelf">
                <GoodIcon {good} size={20} />
                <b class="more fc-caps">{atMost?.[good]}</b>
            </span>
        {/each}
    </span>
{/snippet}

{#snippet staffSections()}
    {#if open}
        <section>
            <h4 class="fc-label">
                At work
                <span class="aside"
                    >{workday === 'done' ? 'has worked today · ' : ''}{emptySlots} open {emptySlots ===
                    1
                        ? 'slot'
                        : 'slots'}{openSlots === emptySlots
                        ? ''
                        : `, counted as ${openSlots}`}</span
                >
            </h4>
            <div class="cards">
                <StaffCard card={CEO} onpress={() => (session.shownCard = CEO)} />
                {#each [...managers, ...staff] as group (group.type)}
                    <StaffCard
                        card={group.type}
                        owner={player}
                        count={group.employees.length}
                        onpress={() => (session.shownCard = group.type)}
                    />
                {/each}
                {#each { length: Math.min(emptySlots, 12) }, index (index)}
                    <span class="slot" aria-hidden="true"></span>
                {/each}
            </div>
        </section>
    {/if}
    {#if beach.length > 0}
        <section>
            <h4 class="fc-label">{open ? 'On the beach' : 'Staff'}</h4>
            <div class="cards">
                {#each beach as group (group.type)}
                    <StaffCard
                        card={group.type}
                        owner={player}
                        count={group.employees.length}
                        note={newHiresNote(group, player.hired)}
                        onpress={() => (session.shownCard = group.type)}
                    />
                {/each}
            </div>
            {#if !open}
                <p class="fc-soft hidden-note">
                    Who works today stays hidden until every chain has chosen.
                </p>
            {/if}
        </section>
    {/if}
    {#if busy.length > 0}
        <section>
            <h4 class="fc-label">On a campaign</h4>
            <div class="cards away">
                {#each busy as entry (entry.employee.id)}
                    {@const campaign = entry.campaign}
                    {#if campaign}
                        <StaffCard
                            card={entry.employee.type}
                            owner={player}
                            note={campaignNote(campaign.tile, campaign.turns)}
                            label="{cardName(entry.employee.type)}: {GOOD_NAMES[
                                campaign.good
                            ]} campaign, {campaignNote(campaign.tile, campaign.turns).replace(
                                '\n',
                                ', '
                            )}"
                            onpress={() => (session.shownCard = entry.employee.type)}
                        >
                            {#snippet noteIcon()}
                                <GoodIcon good={campaign.good} size={13} />
                            {/snippet}
                        </StaffCard>
                    {:else}
                        <StaffCard
                            card={entry.employee.type}
                            owner={player}
                            onpress={() => (session.shownCard = entry.employee.type)}
                        />
                    {/if}
                {/each}
            </div>
        </section>
    {/if}
{/snippet}

{#if brief}
    <div class="check brief fc-paper" data-testid="fcm-company-brief">
        <div class="people">{@render staffSections()}</div>
        <div class="facts">
            <section class="goods">
                <span class="stock">{@render stockLine()}</span>
                {#if sure.length + choices.length + most.length > 0}
                    <span class="making">{@render makingLine()}</span>
                {/if}
                {@render tilesLeft()}
            </section>
            {#if player.milestones.length > 0}
                <section class="held-cards">
                    <h4 class="fc-label">Milestones</h4>
                    {#each player.milestones as id (id)}
                        <button
                            type="button"
                            class="badge"
                            aria-label={milestoneDefinition(id).name}
                            onclick={() => (session.shownMilestone = id)}
                        >
                            <img
                                src={MILESTONE_ART[id]}
                                style:background={milestoneFill(id)}
                                alt=""
                                draggable="false"
                            />
                            <span class="fc-caps">{MILESTONE_CHIP_NAMES[id]}</span>
                        </button>
                    {/each}
                </section>
            {/if}
        </div>
    </div>
{:else}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <article class="check foldable fc-paper" class:active onclick={pressed}>
        <header style:background={chain.fill} style:color={chain.ink}>
            <img class="logo" src={chain.art.logo} alt="" draggable="false" />
            <span class="names">
                <span class="player">{session.nameOf(playerId)}</span>
                <span class="chain fc-script">{chain.name}</span>
            </span>
            {#if player.reserve !== undefined}
                <button
                    type="button"
                    class="reserve-card"
                    aria-label="Reserve card: adds {money(
                        player.reserve
                    )} when the bank first breaks"
                    onclick={() => (session.reserveShown = true)}
                >
                    <img src={RESERVE_ART[player.reserve]} alt="" draggable="false" />
                    <b class="adds fc-caps">+{money(player.reserve)}</b>
                </button>
            {/if}
            <span class="cash fc-caps">{bankrupt ? 'Bankrupt' : money(player.cash)}</span>
        </header>
        <div class="selling">
            <span class="price">
                <span class="fc-label">{price.low === price.high ? 'Price' : 'Could charge'}</span>
                <b class="fc-caps">{priceText(price)}</b>
            </span>
            <span class="mods">
                {#each notes as note (note.label)}
                    <span class="mod"
                        >{note.amount > 0 ? '+' : ''}{money(note.amount)} {note.label}</span
                    >
                {/each}
                {#if waiting.high > 0}
                    <span class="mod"
                        >{spanText(waiting)} {waiting.high === 1 ? 'waitress' : 'waitresses'}</span
                    >
                {/if}
                {#if driveIn}<span class="mod">drive-in</span>{/if}
            </span>
            {@render tilesLeft()}
        </div>
        <section class="stock">{@render stockLine()}</section>
        {#if sure.length + choices.length + most.length > 0}
            <section class="making">{@render makingLine()}</section>
        {/if}
        <button
            type="button"
            class="fold"
            aria-expanded={unfolded}
            onclick={() => session.toggleCheck(playerId)}
        >
            <span>{staffed}</span>
            <svg viewBox="0 0 12 8" class="chevron" class:up={unfolded} aria-hidden="true"
                ><path d="M1.5 1.5 6 6l4.5-4.5"></path></svg
            >
        </button>
        {#if unfolded}
            {@render staffSections()}
        {/if}
        {#if unfolded && player.milestones.length > 0}
            <section>
                <h4 class="fc-label">Milestones</h4>
                <div class="minis">
                    {#each player.milestones as id (id)}
                        {@const milestone = milestoneDefinition(id)}
                        <button
                            type="button"
                            class="mini"
                            style:background={milestoneFill(id)}
                            onclick={() => (session.shownMilestone = id)}
                        >
                            <b class="fc-caps">{milestone.name}</b>
                            <span class="gives">{MILESTONE_BRIEFS[id]}</span>
                            <img src={MILESTONE_ART[id]} alt="" draggable="false" />
                        </button>
                    {/each}
                </div>
            </section>
        {/if}
    </article>
{/if}

<style>
    .check {
        border: 2px solid var(--fc-ink);
        border-radius: 8px;
        overflow: hidden;
        font-size: 14px;
    }
    .check.foldable {
        cursor: pointer;
    }
    .check.active {
        outline: 3px solid var(--fc-mustard);
        outline-offset: 1px;
    }
    header {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 6px 10px 6px 6px;
        border-bottom: 2px solid var(--fc-ink);
    }
    .logo {
        width: 44px;
        height: 44px;
        flex-shrink: 0;
        border: 2px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
        background: var(--fc-paper);
    }
    .names {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
        line-height: 1.15;
    }
    .player {
        overflow: hidden;
        font-size: 15px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .chain {
        overflow: hidden;
        font-size: 18px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .cash {
        font-size: 26px;
        line-height: 1;
    }
    .selling {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 9px;
        padding: 5px 10px 6px;
        border-bottom: 1.5px dashed var(--fc-paper-edge);
    }
    .price {
        display: inline-flex;
        align-items: baseline;
        gap: 6px;
    }
    .price b {
        font-size: 28px;
        line-height: 1;
    }
    .mods {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        gap: 0 5px;
        color: var(--fc-ink-soft);
        font-size: 12px;
        line-height: 1.25;
    }
    .mod {
        white-space: nowrap;
    }
    .mod + .mod::before {
        margin-right: 5px;
        content: '·';
    }
    .left {
        display: flex;
        flex-shrink: 0;
        gap: 3px;
    }
    .tile {
        width: 24px;
        height: 24px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 3px;
        object-fit: cover;
    }
    .tile.placed {
        border: 1.5px dashed var(--fc-paper-edge);
    }
    .aside {
        margin-left: 6px;
        font-family: var(--fc-text);
        font-size: 12px;
        font-weight: 400;
        letter-spacing: 0;
        text-transform: none;
        color: var(--fc-ink-soft);
    }
    .stock {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 16px;
        padding-top: 7px;
        padding-bottom: 7px;
    }
    .stock h4 {
        margin: 0 2px 0 0;
    }
    .shelf {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
    }
    .freezer {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        font-size: 12.5px;
        font-weight: 600;
        white-space: nowrap;
    }
    .held {
        font-size: 21px;
        line-height: 1;
    }
    .making {
        display: flex;
        align-items: center;
        gap: 12px;
        padding-top: 5px;
        padding-bottom: 6px;
        color: var(--fc-ink-soft);
    }
    .making h4 {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        align-items: flex-end;
        margin: 0;
        line-height: 1.15;
        white-space: nowrap;
    }
    .upto {
        margin-top: -2px;
        font-family: var(--fc-text);
        font-size: 12px;
        font-weight: 400;
        letter-spacing: 0;
        line-height: 1;
        text-transform: none;
    }
    .run {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px 11px;
    }
    .run .shelf {
        gap: 3px;
    }
    .more {
        font-size: 17px;
        line-height: 1;
    }
    .run .either {
        gap: 1px;
    }
    .either b {
        margin-left: 2px;
    }
    .slash {
        font-size: 16px;
        line-height: 1;
    }
    .quiet {
        margin: 0;
        font-size: 13px;
    }
    .reserve-card {
        position: relative;
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        margin: 0 3px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--fc-ink);
        cursor: pointer;
    }
    .reserve-card img {
        height: 44px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 3px;
    }
    .adds {
        position: absolute;
        padding: 1px 3px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 3px;
        background: var(--fc-paper);
        font-size: 12px;
        line-height: 1;
    }
    section {
        padding: 6px 10px 9px;
    }
    section + section,
    .fold + section {
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .fold {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        padding: 6px 10px;
        border: 0;
        border-top: 1.5px dashed var(--fc-paper-edge);
        background: none;
        color: var(--fc-ink-soft);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
    }
    .chevron {
        width: 12px;
        height: 8px;
        flex-shrink: 0;
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .chevron.up {
        transform: rotate(180deg);
    }
    h4 {
        margin: 0 0 7px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: 9px 8px;
        --staff-width: 54px;
    }
    .slot {
        width: var(--staff-width);
        min-height: 57px;
        border: 1.5px dashed var(--fc-paper-edge);
        border-radius: 6px;
    }
    .hidden-note {
        margin: 6px 0 0;
        font-size: 13px;
    }
    .brief {
        border: 0;
        border-bottom: 2px solid var(--fc-ink);
        border-radius: 0;
        container-type: inline-size;
    }
    .brief section {
        min-width: 0;
        padding: 0;
        border-top: 0;
    }
    .people {
        display: flex;
        flex-wrap: wrap;
        gap: 7px 28px;
        padding: 8px 12px;
    }
    .people:empty {
        display: none;
    }
    .brief h4 {
        margin-bottom: 3px;
        font-size: 11.5px;
    }
    .brief .cards {
        gap: 6px 5px;
        --staff-width: 50px;
    }
    .brief .slot {
        min-height: 52px;
    }
    .brief .cards.away {
        --staff-width: 54px;
    }
    .facts {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 34px;
        padding: 6px 12px 8px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .people:empty + .facts {
        border-top: 0;
    }
    .brief .goods {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 16px;
    }
    .brief .stock,
    .brief .making {
        display: inline-flex;
        flex-wrap: nowrap;
        gap: 9px;
        padding: 0;
    }
    .brief .goods h4 {
        margin-bottom: 0;
    }
    .brief .freezer {
        margin-left: 0;
    }
    .brief .held-cards {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
    }
    .brief .held-cards h4 {
        margin: 0 2px 0 0;
    }
    @container (width < 600px) {
        .facts {
            display: block;
            padding: 0;
        }
        .brief .goods {
            padding: 6px 12px 7px;
        }
        .brief .left {
            margin-left: auto;
        }
        .brief .held-cards {
            padding: 6px 12px 8px;
            border-top: 1.5px dashed var(--fc-paper-edge);
        }
    }
    @container (width >= 600px) {
        .brief .cards {
            --staff-width: 54px;
        }
        .brief .slot {
            min-height: 57px;
        }
    }
    .badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 1px 6px 1px 1px;
        border: 1.2px solid var(--fc-paper-edge);
        border-radius: 5px;
        background: #fdf6e3;
        color: var(--fc-ink);
        font-size: 13px;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
    }
    .badge img {
        width: 24px;
        height: 22px;
        border: 1px solid var(--fc-ink);
        border-radius: 2px;
        background: var(--fc-paper);
        object-fit: contain;
    }
    .minis {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 9px 8px;
        padding: 0 4px 5px 0;
    }
    .mini {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-height: 62px;
        padding: 4px 5px 16px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 6px;
        color: var(--fc-ink);
        font-family: inherit;
        text-align: center;
        line-height: 1.1;
        cursor: pointer;
    }
    .mini b {
        font-size: 11.5px;
        line-height: 1;
    }
    .mini .gives {
        font-size: 11px;
        text-wrap: balance;
    }
    .mini img {
        position: absolute;
        right: -6px;
        bottom: -7px;
        width: 28px;
        max-height: 26px;
        object-fit: contain;
    }
</style>
