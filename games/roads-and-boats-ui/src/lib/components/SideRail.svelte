<script lang="ts">
    import { HistoryControls, type DefaultTab } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon, { type IconName } from './ui/Icon.svelte'

    // The side column when it is folded away. A phone held sideways has the history buttons in the
    // head, and no height for them here.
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
    {#if !session.sideways}
        <HistoryControls
            orientation="vertical"
            enabledColor="text-(--rb-ink)"
            disabledColor="text-(--rb-off)"
            borderClass=""
        />
    {/if}
</div>

<style>
    .rail {
        display: flex;
        flex: 1;
        flex-direction: column;
        align-items: center;
        min-height: 0;
        overflow: hidden auto;
        border-right: 2.5px solid var(--rb-ink);
        color: var(--rb-ink);
        background: var(--rb-cardboard);
        scrollbar-width: none;
    }

    button {
        position: relative;
        display: grid;
        flex: none;
        place-items: center;
        width: 100%;
        height: 44px;
        border-bottom: 2px solid var(--rb-ink);
        touch-action: manipulation;
    }

    i {
        position: absolute;
        top: 7px;
        right: 8px;
        width: 10px;
        height: 10px;
        border: 1.5px solid var(--rb-ink);
        border-radius: 50%;
        background: #c81e1e;
    }
</style>
