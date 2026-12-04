<script lang="ts">
    import { GameChatMessage } from '@tabletop/common'
    import { StarSolid } from 'flowbite-svelte-icons'
    import { onMount } from 'svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import { adminChatAuthorBgColor, slimChatQuery } from './chatPresentation.js'
    import { createTimeAgo } from '$lib/utils/timeAgo.js'
    import { flip } from 'svelte/animate'
    import { fade } from 'svelte/transition'
    import { quartIn } from 'svelte/easing'
    import type { ChatEvent } from '$lib/services/chatService'
    import ChatComposer from './ChatComposer.svelte'
    import ChatLine from './ChatLine.svelte'
    import { canReportMessage } from './chatReports.js'
    import { getSpansForText, textSplit } from './chatText.js'
    import ReportMessageButton from './ReportMessageButton.svelte'
    import { getGameSession } from '$lib/model/gameSessionContext.js'

    let {
        framed = true,
        height = 'h-full min-h-0',
        timeColor = 'text-gray-600',
        messageTextColor = 'text-gray-200',
        composerTextColor = 'text-gray-200',
        messageHoverColor = 'hover:bg-gray-800',
        bgColor = 'bg-transparent',
        inputBgColor = 'bg-gray-700',
        inputBorderColor = 'border-gray-500',
        borderColor = 'border-gray-700'
    }: {
        framed?: boolean
        height?: string
        timeColor?: string
        messageTextColor?: string
        composerTextColor?: string
        messageHoverColor?: string
        bgColor?: string
        inputBgColor?: string
        inputBorderColor?: string
        borderColor?: string
    } = $props()
    const timeAgo = createTimeAgo()
    const desktop = new MediaQuery(slimChatQuery)

    let gameSession = getGameSession()
    let chatService = gameSession.chatService
    let messagePanel: HTMLDivElement | undefined = $state()
    let selectedMessageId: string | undefined = $state(undefined)

    function reportMessage(message: GameChatMessage) {
        selectedMessageId = undefined
        chatService.reportGameChatMessage?.(message)
    }

    let messages: GameChatMessage[] = $derived.by(() => {
        return (gameSession.currentGameChat?.messages ?? []).toSorted(
            (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
        )
    })

    let playerInitials: Record<string, string> = $derived.by(() => {
        return gameSession.game.players.reduce(
            (acc, player) => {
                acc[player.id] = player.name[0].toUpperCase()
                return acc
            },
            {} as Record<string, string>
        )
    })

    async function chatListener(event: ChatEvent) {
        if (messagePanel?.scrollTop === 0) {
            gameSession.advanceChatReadPosition(event.message.timestamp)
        }
    }

    onMount(() => {
        chatService.addListener(chatListener)
        gameSession.markChatRead()

        return () => {
            chatService.removeListener(chatListener)
        }
    })

    function scrollToBottom() {
        messagePanel?.scrollTo({ top: 0, behavior: 'smooth' })
    }

    function onScroll(event: Event) {
        if ((event.target as HTMLDivElement).scrollTop === 0) {
            if (messages.length > 0) {
                gameSession.advanceChatReadPosition(messages[0].timestamp)
            }
        }
    }
</script>

{#snippet newMessageIndicator()}
    <button
        in:fade={{ duration: 200 }}
        out:fade={{ duration: 21 }}
        onclick={() => scrollToBottom()}
        class="rounded-full bg-blue-700 text-gray-200 px-3 py-2 text-xs"
    >
        New Messages {'\u2193'}
    </button>
{/snippet}

{#snippet chatMessage(message: GameChatMessage)}
    <!-- A touch screen has no hover, so a tap reveals the Report button; keyboards reach it directly. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div
        class="group relative flex flex-row justify-start items-start gap-x-2 py-2 {messageHoverColor}"
        onclick={canReportMessage(gameSession, message)
            ? () => (selectedMessageId = selectedMessageId === message.id ? undefined : message.id)
            : undefined}
    >
        {#if message.admin}
            <div
                class="shrink-0 grow-0 flex justify-center items-center w-[36px] h-[36px]"
                style:color={adminChatAuthorBgColor}
                aria-label="Admin"
            >
                <StarSolid class="w-8 h-8" />
            </div>
        {:else}
            <div
                class="shrink-0 grow-0 flex justify-center items-center rounded-full w-[36px] h-[36px] text-xl font-bold"
                style:background-color={gameSession.colors.getPlayerBgColorValue(message.playerId)}
                style:color={gameSession.colors.getPlayerTextColorValue(message.playerId)}
            >
                {playerInitials[message.playerId ?? 'unknown'] ?? ''}
            </div>
        {/if}
        <div class="flex flex-col justify-center items-start">
            <p class="text-xs {timeColor}">{timeAgo.format(message.timestamp)}</p>
            {#each textSplit(message.text) as text, i (i)}
                <p
                    class="{message.redacted
                        ? `${timeColor} italic`
                        : messageTextColor} {message.admin ? 'font-bold' : ''}"
                >
                    {#each getSpansForText(text) as span, j (j)}
                        {#if span[1]}
                            <span class="text-2xl leading-none align-middle">{span[0]}</span>
                        {:else}
                            {span[0]}
                        {/if}
                    {/each}
                </p>
            {/each}
        </div>
        {#if canReportMessage(gameSession, message)}<ReportMessageButton
                shown={selectedMessageId === message.id}
                onclick={() => reportMessage(message)}
            />{/if}
    </div>
{/snippet}

<div
    class="relative flex min-h-0 flex-col justify-end items-center w-full p-2 {framed
        ? 'rounded-lg border'
        : ''} {borderColor} gap-y-2 text-sm {bgColor} {height} overflow-hidden"
>
    {#if gameSession.hasUnreadMessages && messagePanel && messagePanel.scrollTop !== 0}
        <div class="absolute top-4 left-0 w-full z-10 flex justify-center">
            {@render newMessageIndicator()}
        </div>
    {/if}
    <div
        bind:this={messagePanel}
        onscroll={onScroll}
        class="w-full min-h-0 flex-1 overflow-auto flex flex-col-reverse"
        style="overflow-anchor:auto"
    >
        <div class="flex flex-col-reverse justify-end items-start text-white w-full">
            {#each messages as message (message.id)}
                <div
                    in:fade={{ duration: 200, easing: quartIn }}
                    animate:flip={{ duration: 100 }}
                    class="w-full"
                    style="transform: translateZ(0);"
                >
                    {#if desktop.current}<ChatLine
                            {message}
                            {timeColor}
                            {messageTextColor}
                            {messageHoverColor}
                        />{:else}{@render chatMessage(message)}{/if}
                </div>
            {/each}
        </div>
    </div>
    <ChatComposer {composerTextColor} {inputBgColor} {inputBorderColor} />
</div>
