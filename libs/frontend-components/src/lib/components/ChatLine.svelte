<script lang="ts">
    import { conversationMessageAuthorName, type GameChatMessage } from '@tabletop/common'
    import { StarSolid } from 'flowbite-svelte-icons'
    import { getGameSession } from '$lib/model/gameSessionContext.js'
    import { adminChatAuthorBgColor } from './chatPresentation.js'
    import { canReportMessage } from './chatReports.js'
    import { getSpansForText, textSplit } from './chatText.js'
    import { clockTime } from '$lib/utils/clockTime.js'
    import ReportMessageButton from './ReportMessageButton.svelte'

    let {
        message,
        time,
        colon = false,
        timeColor = 'text-gray-600',
        messageTextColor = 'text-gray-200',
        messageHoverColor = ''
    }: {
        message: GameChatMessage
        /** The time as the host writes it; the hour today, or the day, otherwise. */
        time?: string
        /** Whether a colon sets the author apart, where other lines begin with a name too. */
        colon?: boolean
        timeColor?: string
        messageTextColor?: string
        messageHoverColor?: string
    } = $props()
    const gameSession = getGameSession()
    const reportable = $derived(canReportMessage(gameSession, message))
    let reportShown = $state(false)
    function shortTime(timestamp: Date) {
        return timestamp.toDateString() === new Date().toDateString()
            ? clockTime(timestamp)
            : timestamp.toLocaleDateString([], { month: 'short', day: 'numeric' })
    }
</script>

<!-- A touch screen has no hover, so a tap reveals the Report button; keyboards reach it directly. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
    class="chat-line group {messageHoverColor}"
    onclick={reportable ? () => (reportShown = !reportShown) : undefined}
>
    <time class={timeColor} title={message.timestamp.toLocaleString()}
        >{time ?? shortTime(message.timestamp)}</time
    >
    {#if message.admin}
        <span class="author-mark" style:color={adminChatAuthorBgColor}
            ><StarSolid class="w-4 h-4" /></span
        >
    {:else}
        <span class="author-mark"
            ><span
                class="author-dot"
                style:background={gameSession.colors.getPlayerBgColorValue(message.playerId)}
            ></span></span
        >
    {/if}
    <div class="chat-line-text {message.redacted ? `${timeColor} italic` : messageTextColor}">
        <strong>{conversationMessageAuthorName(gameSession.game, message)}{colon ? ':' : ''}</strong
        >
        {#each textSplit(message.text) as text, i (i)}{#if i}<br />{/if}<span
                class:font-bold={message.admin}
                >{#each getSpansForText(text) as span, j (j)}{#if span[1]}<span
                            class="chat-line-emoji">{span[0]}</span
                        >{:else}{span[0]}{/if}{/each}</span
            >{/each}
    </div>
    {#if reportable}<ReportMessageButton
            small
            shown={reportShown}
            onclick={() => {
                reportShown = false
                gameSession.chatService.reportGameChatMessage?.(message)
            }}
        />{/if}
</div>

<style>
    .chat-line {
        position: relative;
        display: flex;
        align-items: flex-start;
        gap: 7px;
        padding: 1px 4px;
        border-radius: 4px;
        font-size: 13px;
        line-height: 20px;
    }
    .chat-line time {
        flex: none;
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }
    .author-mark {
        display: grid;
        place-items: center;
        flex: none;
        width: 15px;
        height: 20px;
    }
    .author-dot {
        width: 11px;
        height: 11px;
        border-radius: 50%;
    }
    .chat-line-text {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .chat-line-emoji {
        font-size: 16px;
        line-height: 1;
    }
</style>
