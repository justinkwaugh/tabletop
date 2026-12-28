<script lang="ts" module>
    const DEFAULT_TABS = ['players', 'history', 'chat'] as const
    export type DefaultTab = (typeof DEFAULT_TABS)[number]

    function isDefaultTab(key: string | undefined): key is DefaultTab {
        return DEFAULT_TABS.some((tab) => tab === key)
    }
</script>

<script lang="ts">
    import { getGameSession } from '$lib/model/gameSessionContext.js'
    import { onMount, type Snippet } from 'svelte'
    import { Tabs, TabItem, Indicator } from 'flowbite-svelte'
    import { UserCircleSolid, ClockSolid, AnnotationSolid } from 'flowbite-svelte-icons'
    import { toastNewChatMessages } from '$lib/components/chatToasts.js'
    import GameToaster from '$lib/components/GameToaster.svelte'
    import GameChat from '$lib/components/GameChat.svelte'
    import { findHistoryPanel } from '$lib/components/historyPanel.svelte.js'
    import { findSideFold } from '$lib/components/sideFold.js'

    let {
        history,
        playersPanel,
        chat,
        playersTitle,
        historyTitle,
        chatTitle,
        fontClass = '',
        contentClass,
        activeTabClass,
        inactiveTabClass,
        selectedTab = $bindable()
    }: {
        history?: Snippet
        playersPanel?: Snippet
        chat?: Snippet
        playersTitle?: string
        historyTitle?: string
        chatTitle?: string
        fontClass?: string
        contentClass?: string
        activeTabClass?: string
        inactiveTabClass?: string
        selectedTab?: DefaultTab
    } = $props()

    let gameSession = getGameSession()

    const sideFold = findSideFold()
    const chatShown = $derived(selectedTab === 'chat' && !sideFold?.folded)
    let showNewMessageIndicator: boolean = $derived(gameSession.hasUnreadMessages && !chatShown)

    let activeTabClasses = $derived(
        `relative box-border ${activeTabClass ?? 'py-1 px-3 bg-gray-300 border-2 border-transparent rounded-lg text-gray-900'}`
    )
    let inactiveTabClasses = $derived(
        `relative box-border ${inactiveTabClass ?? 'text-gray-200 py-1 px-3 rounded-lg border-2 border-transparent hover:border-gray-700'}`
    )

    onMount(() => toastNewChatMessages(gameSession, () => chatShown))

    const historyPanel = findHistoryPanel()
    let tabList: Element | undefined
    onMount(() =>
        historyPanel?.placeAt({
            get available() {
                return history !== undefined
            },
            open: () => (selectedTab = 'history'),
            element: () => tabList
        })
    )
</script>

{#if !sideFold}
    <GameToaster />
{/if}
<Tabs
    bind:selected={
        () => selectedTab,
        (key) => {
            if (isDefaultTab(key)) selectedTab = key
        }
    }
    {@attach (list) => {
        tabList = list
    }}
    tabStyle="pill"
    classes={{
        content: contentClass ?? 'p-0 mt-0 dark:bg-transparent h-full overflow-auto rounded-lg'
    }}
>
    {#if playersPanel}
        <TabItem
            key="players"
            open
            activeClass={activeTabClasses}
            inactiveClass={inactiveTabClasses}
        >
            {#snippet titleSlot()}
                <div class="flex items-center gap-2 {fontClass}">
                    <UserCircleSolid size="md" />
                    {playersTitle ?? 'Players'}
                </div>
            {/snippet}
            {#if playersPanel}
                {@render playersPanel()}
            {/if}
        </TabItem>
    {/if}
    {#if history}
        <TabItem key="history" activeClass={activeTabClasses} inactiveClass={inactiveTabClasses}>
            {#snippet titleSlot()}
                <div class="flex items-center gap-2 {fontClass}">
                    <ClockSolid size="md" />
                    {historyTitle ?? 'History'}
                </div>
            {/snippet}
            {#if history}
                {@render history()}
            {/if}
        </TabItem>
    {/if}
    {#if gameSession.chatAvailable}
        <TabItem key="chat" activeClass={activeTabClasses} inactiveClass={inactiveTabClasses}>
            {#snippet titleSlot()}
                <div class="flex items-center gap-2 {fontClass}">
                    <AnnotationSolid size="md" />
                    {chatTitle ?? 'Chat'}
                    {#if showNewMessageIndicator}
                        <Indicator
                            color="red"
                            size="lg"
                            placement="top-right"
                            class="-end-0.5 text-xs font-bold text-white w-4 h-4 border border-gray-200"
                        ></Indicator>
                    {/if}
                </div>
            {/snippet}
            {#if !sideFold?.folded}
                {#if chat}
                    {@render chat()}
                {:else}
                    <GameChat />
                {/if}
            {/if}
        </TabItem>
    {/if}
</Tabs>
