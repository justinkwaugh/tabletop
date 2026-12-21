<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import {
        ERA_DEFINITIONS,
        NATIONS,
        WaterworkKind,
        hex,
        isAcquireNation,
        isAnswerRequest,
        isBidForNation,
        isBidPrimogeniture,
        isBuyCard,
        isBuyLand,
        isDigCanal,
        isDissolveBarahshum,
        isDissolveCalah,
        isDistributeWater,
        isOfferForNation,
        isPayTribute,
        isProposeAssimilation,
        isRaisePrices,
        isSellLand,
        isSettleNation,
        isUseDer,
        tokenFigure,
        type HexId,
        type KingdomId
    } from '@tabletop/ur-1830-bc'
    import { BOARD_TERRAIN } from '$lib/utils/boardArt.js'
    import { tributeRows } from '$lib/utils/historyRows.js'
    import { landTypeName } from '$lib/utils/landTypes.js'
    import { tracedCanals } from '$lib/utils/trace.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import WaterworkToken from '../board/WaterworkToken.svelte'
    import LandChip from './LandChip.svelte'
    import Spl from './Spl.svelte'
    import StateChip from './StateChip.svelte'
    import Who from './Who.svelte'

    // One action of the record drawn with the game's own pieces: land as the market colours it,
    // states by their colour and shape, players by their markers, waterworks as their tokens.
    // Anything without a picture says its line of text, if it has one.
    let {
        action,
        text,
        kingdomId
    }: { action: GameAction; text: string | undefined; kingdomId?: KingdomId } = $props()

    // Areas of one type in one state drawn as one chip with a count.
    function grouped(hexIds: readonly HexId[]): { hexId: HexId; count: number }[] {
        const groups = new Map<string, { hexId: HexId; count: number }>()
        for (const hexId of hexIds) {
            const area = hex(hexId)
            const key = `${area.terrain}|${area.city}|${area.kingdom}`
            const group = groups.get(key)
            if (group) group.count += 1
            else groups.set(key, { hexId, count: 1 })
        }
        return [...groups.values()]
    }

    const nation = (nationId: keyof typeof NATIONS) => NATIONS[nationId].name
</script>

{#snippet token(kind: WaterworkKind, figure: string, owner: KingdomId | undefined)}
    <svg class="token" viewBox="-20 -20 40 40" aria-hidden="true">
        <WaterworkToken
            x={0}
            y={0}
            {kind}
            fill={owner ? StateColor[owner] : '#d8cbb0'}
            ink={owner ? StateInk[owner] : '#2b2420'}
            {figure}
        />
    </svg>
{/snippet}

{#snippet lands(hexIds: readonly HexId[])}
    {#each grouped(hexIds) as group (group.hexId)}<LandChip
            hexId={group.hexId}
            count={group.count}
        />{' '}{/each}
{/snippet}

{#if isBuyLand(action) || isUseDer(action)}
    <span class="clause">
        Settled <LandChip hexId={action.hexId} />
        {#if action.metadata?.previousOwnerId}
            from <Who playerId={action.metadata.previousOwnerId} />
        {/if}
        {#if isUseDer(action)}
            <span class="aside">with Der</span>
        {:else if action.metadata && action.metadata.price > 0}
            for <Spl amount={action.metadata.price} />
        {/if}
    </span>
{:else if isSellLand(action)}
    <span class="clause">
        Sold {@render lands(action.hexIds)}
        {#if action.metadata}
            for <Spl amount={action.metadata.sales.reduce((sum, sale) => sum + sale.price, 0)} />
        {/if}
    </span>
{:else if isBidPrimogeniture(action)}
    <span class="clause">Bid <Spl amount={action.amount} /> for primogeniture</span>
{:else if isAcquireNation(action)}
    <span class="clause">
        Took <b>{nation(action.nationId)}</b> by treaty
        {#if action.metadata}<Spl amount={action.metadata.price} />{/if}
    </span>
{:else if isOfferForNation(action)}
    <span class="clause"
        >Offered <Spl amount={action.amount} /> for <b>{nation(action.nationId)}</b></span
    >
{:else if isSettleNation(action) && action.metadata?.kind === 'auctionOpened' && action.metadata.bidderIds}
    <span class="clause">
        {#each action.metadata.bidderIds as bidderId (bidderId)}<Who
                playerId={bidderId}
                bare
            />{' '}{/each}
        had offered for <b>{nation(action.metadata.nationId)}</b>, so it went to auction
    </span>
{:else if isSettleNation(action) && action.metadata?.playerId}
    <span class="clause">
        <Who playerId={action.metadata.playerId} /> acquired
        <b>{nation(action.metadata.nationId)}</b>
        <Spl amount={action.metadata.amount} />
    </span>
{:else if isBidForNation(action)}
    <span class="clause">Bid <Spl amount={action.amount} /></span>
{:else if isDigCanal(action)}
    {@const canals = tracedCanals(action).length}
    <span class="clause">
        {#if canals === 1}
            Dug a canal between <LandChip hexId={action.path[0]} /> and
            <LandChip hexId={action.path[action.path.length - 1]} />
        {:else}
            Dug {canals} canals from <LandChip hexId={action.path[0]} /> to
            <LandChip hexId={action.path[action.path.length - 1]} />
        {/if}
    </span>
{:else if isBuyCard(action)}
    {@const metadata = action.metadata}
    {#if metadata?.dawn}
        <span class="clause dawn">Era {ERA_DEFINITIONS[metadata.dawn.era].name} dawned</span>
    {/if}
    {#if action.use === 'crew'}
        <span class="clause">
            {#if metadata}
                Hired an era {ERA_DEFINITIONS[metadata.era].name} crew <Spl
                    amount={metadata.price}
                />
            {:else}
                Hired a crew
            {/if}
        </span>
    {:else}
        {@const kind = action.use === 'pump' ? WaterworkKind.Pump : WaterworkKind.Reservoir}
        <span class="clause">
            <span class="glued"
                >{#if metadata}{@render token(
                        kind,
                        tokenFigure(metadata.era, kind),
                        kingdomId
                    )}{/if}
                {metadata?.requested ? 'Asked to build' : 'Built'}</span
            >
            {kind === WaterworkKind.Pump ? 'a pump' : 'a reservoir'}
            {#if action.hexId}on <LandChip hexId={action.hexId} />{/if}
            {#if metadata && !metadata.requested}<Spl amount={metadata.price} />{/if}
        </span>
    {/if}
{:else if isDissolveCalah(action)}
    <span class="clause">
        Dissolved Calah for a {action.kind} on <LandChip hexId={action.hexId} />
    </span>
{:else if isDissolveBarahshum(action)}
    <span class="clause">
        Dissolved Barahshum for a canal to <LandChip hexId={action.hexId} />
    </span>
{:else if isProposeAssimilation(action)}
    <span class="clause">
        {action.metadata?.requested ? 'Offered' : 'Assimilated'}
        {#if action.metadata?.requested}
            <Spl amount={action.price} /> to assimilate {nation(action.nationId)}
        {:else}
            {nation(action.nationId)} for <Spl amount={action.price} />
        {/if}
    </span>
{:else if isAnswerRequest(action)}
    <span class="clause">
        <Who playerId={action.playerId} />
        {action.accept ? 'agreed' : 'refused'}
    </span>
{:else if isDistributeWater(action)}
    {@const waterwork = action.metadata?.waterwork}
    {@const sent = action.forward.reduce((sum, entry) => sum + entry.amount, 0)}
    <span class="clause">
        <span class="glued"
            >{#if waterwork}{@render token(
                    waterwork.kind,
                    tokenFigure(waterwork.era, waterwork.kind),
                    waterwork.kingdomId
                )}{/if}
            {#if action.irrigate.length > 0}Watered{/if}</span
        >
        {#if action.irrigate.length > 0}{@render lands(action.irrigate)}{/if}
        {#if sent > 0}<span class="aside">pumped {sent} on</span>{/if}
        {#if action.irrigate.length === 0 && sent === 0}<span class="aside">used none</span>{/if}
    </span>
{:else if isPayTribute(action) && action.metadata}
    <div class="table">
        <span class="title">Tribute</span>
        {#each tributeRows(action.metadata.tributes) as entry (entry.kingdomId ?? entry.playerId)}
            <span class="payer">
                {#if entry.kingdomId}<StateChip
                        kingdomId={entry.kingdomId}
                    />{:else if entry.playerId}<Who playerId={entry.playerId} bare />{/if}
                <Spl amount={entry.amount} sign />
            </span>
            <span class="aside">{entry.nations.map(nation).join(', ')}</span>
        {/each}
    </div>
{:else if isRaisePrices(action) && action.metadata}
    {@const rises = action.metadata.rises.filter((rise) => rise.to !== rise.from)}
    <span class="clause">
        Land prices rose:
        {#each rises as rise (rise.type)}
            <span
                class="price"
                style:--land={BOARD_TERRAIN[rise.type].paper}
                title={landTypeName(rise.type)}>{rise.from} → <b>{rise.to}</b></span
            >{' '}
        {/each}
    </span>
{:else if text !== undefined}
    <span class="clause">{text}</span>
{/if}

<style>
    .clause {
        display: inline;
        line-height: 21px;
    }
    .dawn {
        display: block;
        font-family: 'Ur Cinzel', serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }
    .aside {
        color: color-mix(in srgb, var(--ur-bitumen) 70%, transparent);
        font-size: 12px;
    }
    .token {
        display: inline-block;
        width: 17px;
        height: 17px;
        vertical-align: -4px;
    }
    .price {
        display: inline-block;
        padding: 0 5px;
        border-radius: 3px;
        background: var(--land);
        box-shadow: inset 0 0 0 1px rgba(28, 18, 12, 0.45);
        font-size: 12px;
        line-height: 18px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    .glued {
        white-space: nowrap;
    }
    .table {
        display: grid;
        grid-template-columns: max-content 1fr;
        align-items: baseline;
        column-gap: 10px;
        row-gap: 2px;
    }
    .payer {
        padding-left: 6px;
        white-space: nowrap;
    }
    .title {
        grid-column: 1 / -1;
        font-family: 'Ur Cinzel', serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }
</style>
