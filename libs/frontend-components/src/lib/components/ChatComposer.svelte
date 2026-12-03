<script lang="ts">
    import { Button } from 'flowbite-svelte'
    import { MediaQuery } from 'svelte/reactivity'
    import { getGameSession } from '$lib/model/gameSessionContext.js'
    import { slimChatQuery } from './chatPresentation.js'
    import EmojiPicker from './EmojiPicker.svelte'

    let {
        composerTextColor = 'text-gray-200',
        inputBgColor = 'bg-gray-700',
        inputBorderColor = 'border-gray-500',
        onSend
    }: {
        composerTextColor?: string
        inputBgColor?: string
        inputBorderColor?: string
        onSend?: () => void
    } = $props()
    const desktop = new MediaQuery(slimChatQuery)
    const gameSession = getGameSession()
    let text: string = $state('')
    let input: HTMLTextAreaElement
    let lastCursorPosition: number = -1
    let canCompose: boolean = $derived(gameSession.chatAuthor !== undefined)

    function sizeInput() {
        setHiddenValue(input.value)
    }

    function setHiddenValue(text: string) {
        if (input.parentElement) input.parentElement.dataset.replicatedValue = text
    }

    function sendMessage() {
        if (!canCompose) {
            return
        }

        text = text.trim()

        if (text === '') {
            return
        }

        onSend?.()
        gameSession.sendChatMessage(text).catch((error) => {
            console.error(error)
        })
        input.value = ''
        text = ''
        setHiddenValue('')
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            sendMessage()
        }
    }

    function onEmojiPick(selection: { emoji: string }) {
        lastCursorPosition = input.selectionStart
        const textBefore = text.slice(0, lastCursorPosition)
        const textAfter = text.slice(lastCursorPosition)
        text = textBefore + selection.emoji + textAfter
    }

    function onEmojiHide() {
        if (input) {
            input.focus()
            if (lastCursorPosition < 0) {
                return
            }
            input.setSelectionRange(lastCursorPosition + 1, lastCursorPosition + 1)
        }
        lastCursorPosition = -1
    }
</script>

{#snippet sendIcon(iconClass: string)}
    <svg
        class={iconClass}
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        fill="currentColor"
        viewBox="0 0 24 24"
    >
        <g transform="translate(24, 0) rotate(90)">
            <path
                fill-rule="evenodd"
                d="M12 2a1 1 0 0 1 .932.638l7 18a1 1 0 0 1-1.326 1.281L13 19.517V13a1 1 0 1 0-2 0v6.517l-5.606 2.402a1 1 0 0 1-1.326-1.281l7-18A1 1 0 0 1 12 2Z"
                clip-rule="evenodd"
            ></path>
        </g>
    </svg>
{/snippet}

<div
    class="grow-0 flex flex-row justify-between items-center w-full {desktop.current
        ? `slim-composer gap-x-1 rounded-md border ${inputBgColor} ${inputBorderColor}`
        : 'gap-x-2 text-sm'} {composerTextColor}"
>
    {#if canCompose}
        <EmojiPicker onPick={onEmojiPick} onHidden={onEmojiHide} />
    {/if}
    <div class="grow-wrap w-full {composerTextColor}">
        <textarea
            bind:this={input}
            bind:value={text}
            maxlength="500"
            class="w-full text-current disabled:cursor-not-allowed disabled:opacity-50 {desktop.current
                ? 'border-0 bg-transparent focus:ring-0'
                : `rounded-lg ${inputBgColor} p-2 dark:placeholder-gray-400 border ${inputBorderColor} focus:border-primary-500 dark:focus:ring-primary-500 dark:focus:border-primary-500`}"
            oninput={sizeInput}
            onkeydown={(event) => handleKeyDown(event)}
            rows="1"
            name="message"
            placeholder={desktop.current && canCompose ? 'Message' : ''}
            disabled={!canCompose}
        ></textarea>
    </div>

    {#if desktop.current}
        <button
            type="button"
            class="send"
            title="Send"
            aria-label="Send message"
            disabled={!canCompose || !text.trim()}
            onclick={() => sendMessage()}>{@render sendIcon('w-4 h-4')}</button
        >
    {:else}
        <Button onclick={() => sendMessage()} size="sm" class="px-2 w-[50px]" disabled={!canCompose}
            >{@render sendIcon('w-6 h-6 text-gray-800 dark:text-white')}</Button
        >
    {/if}
</div>

<style>
    .grow-wrap {
        /* easy way to plop the elements on top of each other and have them both sized based on the tallest one's height */
        display: grid;
    }
    .grow-wrap::after {
        /* Note the weird space! Needed to preventy jumpy behavior */
        content: attr(data-replicated-value) ' ';

        /* This is how textarea text behaves */
        white-space: pre-wrap;

        /* Hidden from view, clicks, and screen readers */
        visibility: hidden;
    }
    :global(.grow-wrap > textarea) {
        /* You could leave this, but after a user resizes, then it ruins the auto sizing */
        resize: none;
        font: inherit;
        font-size: 16px;
        /* Firefox shows scrollbar on growth, you can hide like this. */
        overflow: hidden;
    }
    :global(.grow-wrap > textarea, .grow-wrap::after) {
        /* Identical styling required!! */
        padding: 0.625rem;
        max-height: 200px;

        /* Place on top of each other */
        grid-area: 1 / 1 / 2 / 2;
    }
    .slim-composer {
        padding-inline: 8px 4px;
        font-size: 13px;
        line-height: 18px;
    }
    .slim-composer:focus-within {
        border-color: color-mix(in srgb, currentColor 50%, transparent);
    }
    .slim-composer > :global(button) {
        flex: none;
        opacity: 0.6;
    }
    .slim-composer > :global(button:hover:enabled) {
        opacity: 1;
    }
    .slim-composer > .send {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        cursor: pointer;
    }
    .slim-composer > .send:enabled {
        opacity: 1;
    }
    .slim-composer > .send:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .slim-composer .grow-wrap > textarea,
    .slim-composer .grow-wrap::after {
        padding: 5px 4px;
        font-size: 13px;
        line-height: 18px;
    }
    .slim-composer .grow-wrap > textarea::placeholder {
        color: currentColor;
        opacity: 0.5;
    }
</style>
