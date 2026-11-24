<script lang="ts">
    import { Timeline, TimelineItem } from 'flowbite-svelte'
    import { fade } from 'svelte/transition'
    import { flip } from 'svelte/animate'
    import { quartIn } from 'svelte/easing'
    import { createTimeAgo, PlayerName } from '@tabletop/frontend-components'
    import ActionDescription from './ActionDescription.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const timeAgo = createTimeAgo()

    let gameSession = getGameSession()

    let reversedActions = $derived.by(() => {
        const reversed = gameSession.actions
            .toReversed()
            .toSorted(
                (a, b) =>
                    (b.createdAt?.getTime() ?? Date.now()) - (a.createdAt?.getTime() ?? Date.now())
            )
        return reversed
    })
</script>

<div
    class="rounded-lg border border-[var(--pr-line)] text-center p-2 h-full flex flex-col justify-start items-start overflow-hidden min-h-[300px] bg-[var(--pr-panel)]"
>
    <div class="overflow-auto h-full w-full">
        <Timeline class="ms-2 dark:border-[var(--pr-line)]">
            {#if gameSession.game.finishedAt && !gameSession.isViewingHistory}
                <div
                    class="absolute w-3 h-3 bg-[var(--pr-muted)] rounded-full mt-1.5 -start-1.5 border dark:border-[var(--pr-line)] dark:bg-[var(--pr-muted)]"
                ></div>
                <TimelineItem
                    timeClass="dark:text-[var(--pr-muted)]"
                    title=""
                    class="timeline-item text-left mb-5"
                    date={timeAgo.format(gameSession.game.finishedAt)}
                >
                    <p class="mt-1 text-left text-sm text-base font-normal text-[var(--pr-muted)]">
                        The game has ended.
                    </p>
                </TimelineItem>
            {/if}
            {#each reversedActions as action, i (action.id)}
                <div
                    role="button"
                    tabindex={-1}
                    onfocus={() => {}}
                    onkeypress={() => {}}
                    in:fade={{ duration: 200, easing: quartIn }}
                    out:fade={{ duration: 50 }}
                    animate:flip={{ duration: 100 }}
                >
                    <div
                        class="absolute w-3 h-3 bg-[var(--pr-muted)] rounded-full mt-1.5 -start-1.5 border dark:border-[var(--pr-line)] dark:bg-[var(--pr-muted)]"
                    ></div>
                    <TimelineItem
                        timeClass="dark:text-[var(--pr-muted)]"
                        title=""
                        class="timeline-item text-left mb-5"
                        date={action.createdAt ? timeAgo.format(action.createdAt) : 'sometime'}
                    >
                        <p
                            class="mt-1 text-left text-sm text-base font-normal text-[var(--pr-ink)]"
                        >
                            {#if action.playerId}
                                <PlayerName playerId={action.playerId} />
                            {/if}
                            <ActionDescription {action} justify="start" />
                        </p>
                    </TimelineItem>
                </div>
            {/each}
            <div
                class="absolute w-3 h-3 bg-[var(--pr-muted)] rounded-full mt-1.5 -start-1.5 border dark:border-[var(--pr-line)] dark:bg-[var(--pr-muted)]"
            ></div>
            <TimelineItem
                timeClass="dark:text-[var(--pr-muted)]"
                title=""
                class="timeline-item text-left mb-5"
                date={timeAgo.format(gameSession.game.createdAt)}
            >
                <p class="mt-1 text-left text-sm text-base font-normal text-[var(--pr-ink)]">
                    The game was started
                </p>
            </TimelineItem>
        </Timeline>
    </div>
</div>

<!--  fixes a styling issue with timeline-item -->
<style>
    :global(.timeline-item > div) {
        display: none;
    }
</style>
