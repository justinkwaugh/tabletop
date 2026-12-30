<script lang="ts">
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon, { type IconName } from './ui/Icon.svelte'

    let { onopen }: { onopen: (tab: DefaultTab) => void } = $props()

    const session = getGameSession()

    const TABS: Record<DefaultTab, { name: string; icon: IconName }> = {
        players: { name: 'Players', icon: 'players' },
        history: { name: 'History', icon: 'history' },
        chat: { name: 'Chat', icon: 'chat' }
    }
    const tabs: DefaultTab[] = $derived(
        session.chatAvailable ? ['players', 'history', 'chat'] : ['players', 'history']
    )
</script>

<div class="rail">
    {#if !session.layout.sideways}
        <HistoryControls
            orientation="vertical"
            enabledColor="text-(--cn-light)"
            disabledColor="text-[#5b5759]"
            borderClass=""
        />
    {/if}
    {#each tabs as tab (tab)}
        <button
            type="button"
            title={TABS[tab].name}
            aria-label={TABS[tab].name}
            onclick={() => onopen(tab)}
            ><Icon name={TABS[tab].icon} />{#if tab === 'chat' && session.hasUnreadMessages}<i
                ></i>{/if}</button
        >
    {/each}
</div>

<style>
    .rail {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: center;
        min-height: 0;
        overflow: hidden auto;
        border-right: 2px solid var(--cn-slate-low);
        color: var(--cn-light);
        background: var(--cn-film);
        scrollbar-width: none;
    }

    button {
        position: relative;
        display: grid;
        flex: none;
        place-items: center;
        width: 100%;
        height: 44px;
        border-bottom: 2px solid var(--cn-slate-low);
        touch-action: manipulation;
    }

    i {
        position: absolute;
        top: 7px;
        right: 8px;
        width: 10px;
        height: 10px;
        border: 1.5px solid var(--cn-film);
        border-radius: 50%;
        background: #c81e1e;
    }
</style>
