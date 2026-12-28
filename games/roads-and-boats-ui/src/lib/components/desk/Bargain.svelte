<script lang="ts">
    import type { Bargain, Goods } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Name from '../ui/Name.svelte'

    let { fromId, toId, give, take, ferry = [] }: Bargain & { ferry?: Goods } = $props()

    const session = getGameSession()

    const isMine = $derived(fromId === session.me?.playerId)
    const verb = $derived(`${give.length > 0 ? 'offer' : 'ask'}${isMine ? '' : 's'}`)
</script>

{#snippet goods(amounts: Goods)}<GoodsRow goods={amounts} size={28} />{/snippet}

{#if isMine}You{:else}<Name playerId={fromId} />{/if}
{verb}
{#if toId === session.me?.playerId}you{:else}<Name playerId={toId} />{/if}
{#if give.length > 0}
    {@render goods(give)}
    {#if take.length > 0}for {@render goods(take)}{/if}
    {#if ferry.length > 0}{take.length > 0 ? 'and' : ''} for ferrying {@render goods(ferry)}{/if}
{:else}
    {#if take.length > 0}for {@render goods(take)}{/if}
    {#if ferry.length > 0}{take.length > 0 ? 'and' : ''} to ferry {@render goods(ferry)}{/if}
{/if}
