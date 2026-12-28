<script lang="ts">
    import type { GameAction, GameChatMessage } from '@tabletop/common'
    import type { Snippet } from 'svelte'
    import { ChatLine, clockTime, NearTheEnd, pinToNewest } from '@tabletop/frontend-components'
    import { tick } from 'svelte'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import { headerInView } from './headerInView.js'
    import { historySections, newestSectionsFirst } from './historyLines.js'
    import { historyPhaseBackground } from './historyPhaseColor.js'
    import type { HistoryRound } from './historyRounds.js'
    import type { TableHistory } from './tableHistory.svelte.js'
    import { contrastingTextColor } from '../colors/contrastingTextColor.js'
    import AuctionPlayers from '../auctions/AuctionPlayers.svelte'
    import RecordText from './RecordText.svelte'
    import RustedTrains from '../phases/RustedTrains.svelte'
    import HistoryCallout from './HistoryCallout.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    let {
        session,
        history,
        onPreviewMap,
        messages,
        newestFirst = false,
        setup,
        onEndShown
    }: {
        session: EighteenXXSessionView
        history: TableHistory
        onPreviewMap: (action: GameAction) => void
        newestFirst?: boolean
        /** The title's setup, the oldest entry. */
        setup?: Snippet
        /** Chat, oldest first, to show among the lines, which then read newest last. */
        messages?: readonly GameChatMessage[]
        /** The newest line came into view, or is still in view as another arrives. */
        onEndShown?: () => void
    } = $props()
    const rounds = $derived(history.lineRounds)
    const sections = $derived(historySections(rounds, history.lines, messages))
    const shownSections = $derived(newestFirst ? newestSectionsFirst(sections) : sections)
    // With the latest round's header in view no older one sticks over its lines.
    let latestShown = $state(false)
    const latestRoundId = $derived(rounds.at(-1)?.id)
    const watchLatest = headerInView('.log', (inView) => (latestShown = inView))
    let log: HTMLElement | undefined = $state()
    /** Goes to the newest lines, as after the viewer's own message, and follows them. */
    export function followEnd() {
        void tick().then(() => log?.scrollTo({ top: log.scrollHeight }))
    }
    function watchEnd(scrolled: HTMLElement) {
        const tell = () => {
            if (scrolled.scrollHeight - scrolled.scrollTop - scrolled.clientHeight <= NearTheEnd)
                onEndShown?.()
        }
        const observer = new ResizeObserver(() => requestAnimationFrame(tell))
        observer.observe(scrolled)
        for (const content of scrolled.children) observer.observe(content)
        scrolled.addEventListener('scroll', tell, { passive: true })
        return () => {
            observer.disconnect()
            scrolled.removeEventListener('scroll', tell)
        }
    }
</script>

{#snippet setupEntry()}{#if setup}<div class="setup">{@render setup()}</div>{/if}{/snippet}

{#snippet header(round: HistoryRound)}
    <h3
        {@attach round.id === latestRoundId && watchLatest}
        class:unstuck={latestShown && round.id !== latestRoundId}
        style:background={historyPhaseBackground(round.phases, session.presentation.phaseColors)}
        style:--phase-ink={contrastingTextColor(session.presentation.phaseColors[round.phases[0]])}
    >
        <span>{round.title}</span><span class="phase">{session.phaseLabel(round.phases)}</span>
    </h3>
{/snippet}

<div
    class="log"
    class:newest-first={newestFirst}
    role="region"
    aria-label="History lines"
    bind:this={log}
    {@attach watchEnd}
    use:pinToNewest={{ newestFirst, historyComplete: session.hasCompleteHistory }}
>
    <div>
        {#if !newestFirst}{@render setupEntry()}{/if}
        {#each shownSections as section (section.round?.id)}
            <section aria-label={section.round?.label}>
                {#if !newestFirst && section.round}{@render header(section.round)}{/if}
                {#each section.rows as row (row.message ? `chat ${row.message.id}` : row.line.id)}
                    {#if row.message}
                        {@const { playerId } = row.message}
                        <div
                            class="message"
                            style:--player-color={playerId
                                ? session.playerColorValue(playerId)
                                : undefined}
                        >
                            <ChatLine
                                message={row.message}
                                time={clockTime(row.message.timestamp)}
                                colon
                                timeColor="text-[var(--rail-muted,#887969)]"
                                messageTextColor="text-[var(--rail-text,#4b4239)]"
                            />
                        </div>
                    {:else}
                        {@const entry = row.line}
                        <p class:previews={entry.previews}>
                            {#if entry.previews}<button
                                    class="preview"
                                    aria-label={`Preview historical map: ${[entry.company, entry.text].filter(Boolean).join(' ')}`}
                                    aria-pressed={session.historicalMap?.actionId === entry.id}
                                    onclick={() => onPreviewMap(entry.action)}
                                ></button>{/if}
                            {#if entry.time}<time>{clockTime(entry.time)}</time>{/if}
                            {#if entry.companyId && session.mapView.stations[entry.companyId]}<span
                                    class="token"
                                    ><CompanyToken
                                        appearance={session.mapView.stations[entry.companyId]}
                                        size={15}
                                    /></span
                                >{:else if entry.color}<span
                                    class="dot"
                                    style:background={entry.color}
                                ></span>{/if}
                            <span
                                >{#if entry.company}<strong>{entry.company}</strong
                                    >{' '}{/if}{#if entry.actor}<strong>{entry.actor}</strong
                                    >{' '}{/if}<RecordText
                                    text={entry.text}
                                    privateParts={session.privateSwatchParts}
                                />{#if entry.trains.length}{' '}<strong
                                        >{entry.trains.join(', ')}</strong
                                    >{/if}{#if entry.price}{entry.price.connective === '·'
                                        ? ' · '
                                        : ' '}{entry.price.connective === 'for' ? 'for ' : ''}{entry
                                        .price.amount}{/if}{#if entry.operator}{' · '}<span
                                        class="operator"
                                        ><AuctionPlayers players={[entry.operator]} /></span
                                    >{/if}{#if entry.rustedTrains?.length}<small
                                        ><RustedTrains
                                            kinds={entry.rustedTrains}
                                            stations={session.mapView.stations}
                                            trainName={(id) =>
                                                session.trainDepot.trainDefinition(id).name}
                                            trainColors={session.presentation.trainColors}
                                        /></small
                                    >{/if}{#each entry.details as detail, index (index)}<small
                                        ><RecordText
                                            text={detail}
                                            privateParts={session.privateSwatchParts}
                                        /></small
                                    >{/each}</span
                            >
                        </p>
                        {#each entry.callouts as callout (`${callout.kind}:${callout.title}`)}<HistoryCallout
                                {callout}
                            />{/each}
                    {/if}
                {/each}
                {#if newestFirst && section.round}{@render header(section.round)}{/if}
            </section>
        {/each}
        {#if !history.lines.length && !messages?.length && !setup && session.hasCompleteHistory}<p
                class="empty"
            >
                No actions yet.
            </p>{/if}
        {#if newestFirst}{@render setupEntry()}{/if}
    </div>
</div>

<style>
    .log {
        height: 100%;
        overflow: auto;
        padding: 0 12px;
        box-sizing: border-box;
        font-size: 13px;
        line-height: 20px;
    }
    p {
        display: flex;
        align-items: baseline;
        gap: 7px;
        margin: 0 -6px;
        padding: 0 6px;
        border-radius: 4px;
    }
    /* Chat reads apart from the lines about play, which begin with a name too. */
    .message {
        margin: 0 -4px;
        border-radius: 4px;
        background: color-mix(
            in srgb,
            var(--player-color, var(--rail-text)) var(--player-tint, 15%),
            var(--rail-surface, #faf7f1)
        );
    }
    /* The whole line opens the map as it was, beneath its place links, which show the live map. */
    .previews {
        position: relative;
    }
    .preview {
        position: absolute;
        inset: 0;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: none;
        cursor: pointer;
    }
    .previews :global(.place-link) {
        position: relative;
        z-index: 1;
    }
    .preview:hover,
    .preview[aria-pressed='true'] {
        background: var(--rail-hover);
    }
    .preview:focus-visible {
        outline: 2px solid var(--rail-focus, #796047);
        outline-offset: -2px;
    }
    h3 {
        --rail-text: light-dark(#30271f, var(--phase-ink));
        position: sticky;
        z-index: 2;
        top: 0;
        display: flex;
        justify-content: space-between;
        gap: 12px;
        margin: 0 -12px 2px;
        padding: 1px 12px;
        color: var(--rail-text);
        font-size: 13px;
        font-weight: 700;
        line-height: 20px;
    }
    .setup {
        padding: 4px 0;
        border-bottom: 1px solid var(--rail-border, #b9ac99);
    }
    .newest-first .setup {
        border-top: 1px solid var(--rail-border, #b9ac99);
        border-bottom: 0;
    }
    .empty {
        color: var(--rail-muted, #887969);
    }
    section {
        padding-bottom: 2px;
    }
    h3.unstuck {
        position: relative;
    }
    .newest-first section {
        padding: 2px 0 0;
    }
    .newest-first h3 {
        top: auto;
        bottom: 0;
        margin: 2px -12px 0;
    }
    .phase {
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
    }
    time {
        flex: none;
        color: var(--rail-muted);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
    }
    .token {
        display: inline-flex;
        flex: none;
        align-self: flex-start;
        padding-top: 3px;
    }
    .dot {
        flex: none;
        align-self: flex-start;
        width: 11px;
        height: 11px;
        margin: 5px 2px 0;
        border-radius: 50%;
    }
    .operator :global(.player) {
        align-items: baseline;
    }
    small {
        margin-left: 8px;
        color: var(--rail-muted);
        font-size: 12px;
    }
</style>
