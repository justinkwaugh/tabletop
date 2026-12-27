<script lang="ts">
    import { BuildingType, totalGoods } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodsRow from './GoodsRow.svelte'
    import ListRow from './ListRow.svelte'
    import ListSection from './ListSection.svelte'
    import Man from './Man.svelte'
    import PieceIcon from './PieceIcon.svelte'

    const session = getGameSession()
    const { city, market } = session
</script>

<ListSection
    title="Trade"
    note={market.hasMarket ? 'with anyone' : 'needs a man at your Market or theirs'}
>
    <ListRow
        name="Market"
        gist="Any two goods for one"
        off={market.closed !== undefined}
        disabled={market.closed !== undefined}
        onclick={() => {
            if (market.needsMan && market.own) void city.sendMan(market.own)
            else market.openBank()
        }}
    >
        {#snippet shape()}<PieceIcon
                type={BuildingType.Market}
                square={23}
                tallest={62}
            />{/snippet}
        {#snippet end()}
            {#if market.closed}<span class="why">{market.closed}</span>
            {:else if market.needsMan}<span class="mark"></span>Send a man
            {:else if session.me}<Man fill={session.colorOf(session.me.playerId)} size={26} />{/if}
        {/snippet}
    </ListRow>
    {#each market.partners as { player, problem } (player.playerId)}
        <ListRow
            name={session.getPlayerName(player.playerId)}
            person
            off={problem !== undefined}
            disabled={problem !== undefined || !market.building}
            onclick={() => market.openOffer(player.playerId)}
        >
            {#snippet shape()}<Man fill={session.colorOf(player.playerId)} size={36} />{/snippet}
            {#snippet gist()}
                {#if totalGoods(player.estate.goods) > 0}<GoodsRow
                        goods={player.estate.goods}
                        size={24}
                    />{:else}has no goods{/if}
            {/snippet}
            {#snippet end()}
                {#if problem}<span class="why">{problem}</span>
                {:else if !market.hasMarket}has a Market{/if}
            {/snippet}
        </ListRow>
    {/each}
</ListSection>

<style>
    .why {
        font-size: 14px;
        font-weight: 500;
    }

    .mark {
        width: 24px;
        height: 24px;
        border: 2px solid var(--aq-ink);
        border-radius: 2px;
        background: var(--aq-paper-bright);
    }
</style>
