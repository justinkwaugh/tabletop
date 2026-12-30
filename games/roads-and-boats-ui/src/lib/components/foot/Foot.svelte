<script lang="ts">
    import { ActionType, Phase, hasMoved, isAloft, tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OrderCall from './OrderCall.svelte'
    import StationCell from './StationCell.svelte'
    import TileCell from './TileCell.svelte'
    import TransporterCell from './TransporterCell.svelte'
    import WaitingRow from './WaitingRow.svelte'
    import WonderBand from './WonderBand.svelte'
    import WonderPrices from './WonderPrices.svelte'

    const session = getGameSession()
    const { order, trade, wonder, construction, movement, production, drought, flood, cargo } =
        session

    const { working, focus } = $derived(session)
    const left = $derived.by(() => {
        if (working === Phase.Production) return production.toDo.length
        if (working === Phase.Movement) return movement.unmoved
        return flood.open ? flood.left : 0
    })
    const waits = $derived(
        !session.acting ||
            (working === undefined &&
                ![trade.open, wonder.open, drought.open, flood.open].includes(true))
    )
</script>

{#snippet end(words: string, finish: () => void, isMain = false)}
    <button type="button" class="rb-button" class:ink={isMain} onclick={finish}>{words}</button>
{/snippet}

{#snippet done(words: string, finish: () => void)}
    <button
        type="button"
        class="rb-button done"
        class:ink={left === 0}
        disabled={(movement.aloft !== undefined && !movement.crashes) || order.isPlanInTheWay}
        onclick={finish}
        ><span>{words}</span>{#if order.isPlanInTheWay}<small>Fix plan first</small
            >{:else if movement.aloft}<small
                >{movement.crashes ? 'Plane crashes' : 'Land first'}</small
            >{:else if left > 0}<small>{left} left</small>{/if}</button
    >
{/snippet}

<WonderBand />
<div class="foot" class:bar={session.compact}>
    {#if waits}
        <WaitingRow />
    {:else}
        <div class="row">
            {#if wonder.open}<WonderPrices />
            {:else if working === Phase.Production}
                {#each production.stations as station (station.key)}
                    <StationCell
                        {station}
                        chosen={!cargo.hand &&
                            focus === station.tile &&
                            (station.job
                                ? station.job.key === production.job?.key
                                : production.here.length === 0)}
                    />
                {/each}
            {:else if working === Phase.Movement}
                {#each movement.fleet as transporter (transporter.id)}
                    <TransporterCell
                        {transporter}
                        chosen={cargo.hand?.id === transporter.id}
                        done={!isAloft(transporter) &&
                            (!movement.canGo(transporter) || movement.stepsLeft(transporter) === 0)}
                        steps={hasMoved(transporter) ? movement.stepsLeft(transporter) : undefined}
                        goesBack={movement.along.includes(transporter)}
                        onpress={() => cargo.toggle(transporter)}
                    />
                {/each}
            {:else if working === Phase.Building}
                {#each construction.tiles as tile (tile)}
                    <TileCell {tile} chosen={focus === tile} />
                {/each}
            {:else if drought.open}
                {#each drought.boats as boat (boat.id)}
                    <TransporterCell
                        transporter={boat}
                        chosen={drought.toGiveUp.includes(boat)}
                        verb="Give up"
                        onpress={() => drought.toggle(boat)}
                    />
                {/each}
            {:else if flood.open}
                {#each flood.saviors as transporter (transporter.id)}
                    <TransporterCell
                        {transporter}
                        chosen={cargo.hand?.id === transporter.id && !flood.movingHome}
                        onpress={() => cargo.toggle(transporter)}
                    />
                {/each}
                {#if flood.canMoveHome}
                    <button
                        type="button"
                        class="rb-button"
                        aria-pressed={flood.movingHome}
                        onclick={() => flood.toggleHome()}>Move home</button
                    >
                {/if}
            {:else if trade.open}
                {#each trade.partners as playerId (playerId)}
                    <button
                        type="button"
                        class="rb-button partner"
                        aria-pressed={trade.dealing?.toId === playerId}
                        onclick={() => trade.dealWith(playerId)}
                        >{session.getPlayerName(playerId)}</button
                    >
                {/each}
            {/if}
        </div>
        <div class="ends">
            {#if wonder.open}
                {#if wonder.isAsked}
                    {@const count = wonder.planned.length}
                    {@render end('No bricks', () => void wonder.layNone())}
                    {@render end(
                        session.compact || count === 1 ? `Lay ${count}` : `Lay ${count} bricks`,
                        () => wonder.layPlanned(),
                        true
                    )}
                {:else if wonder.isOwnTurn}
                    {@const more = session.compact ? 'No more' : 'No more bricks'}
                    {@render end(wonder.hasLaid ? more : 'No bricks', () => wonder.layNone())}
                {:else if wonder.planned.length > 0}
                    {@render end('Done', () => void wonder.finish(), true)}
                {:else}
                    <OrderCall />
                    {#if wonder.mayDecideLater}
                        {@render end('Ask me later', () => void wonder.decideLater())}
                    {:else}{@render end('No bricks', () => void wonder.finish())}{/if}
                {/if}
            {:else if order.isAskedFirst}
                <button type="button" class="rb-button" onclick={() => order.call()}
                    >New order</button
                >
                <button type="button" class="rb-button ink" onclick={() => order.letStand()}
                    >Keep order</button
                >
            {:else if working !== undefined}
                <OrderCall />
                {#if wonder.mayLayBricks}
                    <button
                        type="button"
                        class="rb-button"
                        aria-label="Done, without laying bricks"
                        disabled={order.isPlanInTheWay}
                        onclick={() => order.endPhase({ skipWonder: true })}
                        ><span>Done,<br />no bricks</span></button
                    >
                {/if}
                {#if session.canAct(ActionType.EndPhase)}{@render done(
                        'Done',
                        () => void order.endPhase()
                    )}{/if}
            {:else if drought.open}{@render done(drought.answer, () => void drought.finish())}
            {:else if flood.open}{@render done('Done', () => void flood.finish())}
            {:else if trade.open}{@render done('Done', () => void trade.finish())}
            {/if}
        </div>
    {/if}
</div>

<style>
    .foot {
        display: flex;
        flex: none;
        flex-flow: row wrap;
        align-items: center;
        gap: 6px 10px;
        padding: 7px 8px;
        border-top: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        min-width: 0;
        padding: 5px 5px 3px 3px;
    }

    .row:empty {
        display: none;
    }

    .ends {
        display: flex;
        flex: 1 0 auto;
        justify-content: flex-end;
        gap: 7px;
    }

    .ends > :global(:last-child:not([popover])) {
        flex: 0 1 200px;
    }

    .ends span {
        line-height: 0.95;
    }

    .done {
        flex-direction: column;
        gap: 2px;
        min-width: 58px;
        font-size: 18px;
    }

    .done span {
        line-height: 1;
    }

    small {
        font-size: 13px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-quiet);
    }

    .bar {
        flex-wrap: nowrap;
        gap: 0;
        height: 60px;
        padding: 0 7px 0 4px;
    }

    .bar .row {
        flex: 1;
        flex-wrap: nowrap;
        height: 100%;
        align-items: center;
        gap: 5px;
        padding: 0 4px;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .bar .ends {
        flex: none;
        margin-left: auto;
        gap: 5px;
    }

    .bar .ends > :global(:last-child) {
        flex: none;
    }

    .bar .partner {
        display: block;
        flex: 1 1 0;
        min-width: 92px;
        padding: 0 7px;
        overflow: hidden;
        font-size: 15px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .bar .ends button {
        padding: 0 9px;
        font-size: 15.5px;
    }

    .bar .done {
        min-width: 72px;
        padding-inline: 4px;
        font-size: 17px;
        white-space: nowrap;
    }
</style>
