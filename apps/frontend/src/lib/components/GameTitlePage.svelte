<script lang="ts">
    import type { Snippet } from 'svelte'
    import { descriptionParagraphs, type GameCatalogEntry } from '@tabletop/common'
    import {
        ArrowRightOutline,
        ArrowUpRightFromSquareOutline,
        UsersOutline
    } from 'flowbite-svelte-icons'
    import BackLink from '$lib/components/BackLink.svelte'
    import RichMessage from '$lib/components/RichMessage.svelte'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { m } from '$lib/paraglide/messages'
    import {
        libraryUrl,
        playerCountText,
        seriesUrl,
        titleMaturityLabel,
        titleSeries
    } from '$lib/utils/libraryTitles'

    let {
        title,
        actionLabel,
        onaction,
        children
    }: {
        title: GameCatalogEntry
        actionLabel: string
        onaction: () => void
        children?: Snippet
    } = $props()
    const { authorizationService } = getAppContext()
    const metadata = $derived(title.metadata)
    const maturityLabel = $derived(titleMaturityLabel(metadata))
    const series = $derived(titleSeries(metadata))
    const paragraphs = $derived(descriptionParagraphs(metadata))
    const libraryHref = $derived(libraryUrl(authorizationService.getSessionUser()))
</script>

<svelte:head><title>{m.library_title_page_title({ name: metadata.name })}</title></svelte:head>

{#snippet credit(text: string)}<span>{text}</span>{/snippet}
{#snippet separator()}<span class="separator">·</span>{/snippet}
{#snippet newTabNote()}<span class="sr-only">{m.library_opens_in_new_tab()}</span>{/snippet}

<main class="title-page collection-page">
    <BackLink
        href={series ? seriesUrl(series) : libraryHref}
        label={series ? series.name : m.library_all_games()}
    />
    <section class="title-intro" class:divided={children} aria-labelledby="title-heading">
        <div class="title-cover">
            <img
                src={title.thumbnailUrl}
                alt={m.library_title_cover_alt({ name: metadata.name })}
                fetchpriority="high"
                data-game-cover={title.id}
            />
        </div>
        <div class="title-copy">
            <div class="facts">
                <span
                    ><UsersOutline class="h-4 w-4" />
                    {playerCountText(metadata)}</span
                ><span>{metadata.year}</span>{#if maturityLabel}<span class="maturity-label"
                        >{maturityLabel}</span
                    >{/if}
            </div>
            <h1 id="title-heading">{metadata.name}</h1>
            <p class="credits">
                <RichMessage
                    parts={m.library_title_designed_by.parts({ designer: metadata.designer })}
                    markup={{ designer: credit }}
                />
            </p>
            {#if metadata.publisher}
                {@const publisher = metadata.publisher}
                {#snippet publisherLink(text: string)}<a
                        href={publisher.url}
                        target="_blank"
                        rel="noopener noreferrer">{text}{@render newTabNote()}</a
                    >{/snippet}
                {#snippet shopLink(text: string)}<a
                        href={publisher.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        >{text}<ArrowUpRightFromSquareOutline
                            class="ml-1 inline h-3.5 w-3.5 align-[-2px]"
                        />{@render newTabNote()}</a
                    >{/snippet}
                <p class="credits publisher">
                    {#if publisher.sellsGame}<RichMessage
                            parts={m.library_title_published_by_seller.parts({
                                publisher: publisher.name
                            })}
                            markup={{ publisher: credit, separator, shop: shopLink }}
                        />{:else}<RichMessage
                            parts={m.library_title_published_by.parts({
                                publisher: publisher.name
                            })}
                            markup={{ publisher: publisherLink }}
                        />{/if}
                </p>
            {/if}
            <div class="description">
                {#each paragraphs as paragraph, index (index)}<p>{paragraph}</p>{/each}
            </div>
            <button class="start-game" onclick={onaction}
                >{actionLabel} <ArrowRightOutline class="h-4 w-4" /></button
            >
        </div>
    </section>
    {@render children?.()}
</main>

<style>
    .title-page {
        padding-bottom: 64px;
        color: var(--color-gray-200);
    }
    .title-intro {
        display: grid;
        grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.4fr);
        align-items: center;
        gap: 56px;
        padding: 16px 0 44px;
    }
    .title-intro.divided {
        border-bottom: 1px solid var(--color-gray-800);
    }
    .title-cover {
        --cover-height: 390px;
        display: flex;
        justify-content: center;
        align-items: center;
        height: var(--cover-height);
    }
    .title-cover img {
        max-width: 100%;
        max-height: var(--cover-height);
        border-radius: 5px;
        object-fit: contain;
        filter: drop-shadow(0 16px 18px #0005);
    }
    .title-copy {
        min-width: 0;
    }
    .facts {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 20px;
        font-size: 13px;
        color: var(--color-blue-300);
    }
    .facts span {
        display: inline-flex;
        align-items: center;
        gap: 7px;
    }
    .facts .maturity-label {
        color: var(--color-orange-300);
    }
    h1 {
        margin-top: 14px;
        font-family: 'Inter', sans-serif;
        font-size: clamp(32px, 3.5vw, 48px);
        font-weight: 650;
        line-height: 1.12;
        letter-spacing: -0.035em;
        overflow-wrap: anywhere;
    }
    .credits {
        margin-top: 12px;
        font-size: 14px;
        color: var(--color-gray-400);
    }
    .credits > span {
        color: var(--color-gray-300);
    }
    .credits.publisher {
        margin-top: 4px;
    }
    .credits > .separator {
        margin: 0 6px;
        color: var(--color-gray-500);
    }
    .credits a {
        color: var(--color-blue-300);
        text-decoration: underline;
        text-underline-offset: 3px;
    }
    .credits a:hover {
        color: var(--color-blue-200);
    }
    .credits a:focus-visible {
        outline: 2px solid var(--color-blue-300);
        outline-offset: 2px;
    }
    .description {
        margin-top: 24px;
        color: var(--color-gray-300);
        font-size: 15px;
        line-height: 1.7;
    }
    .description p + p {
        margin-top: 12px;
    }
    .start-game {
        display: inline-flex;
        align-items: center;
        gap: 18px;
        min-height: 48px;
        margin-top: 28px;
        padding: 0 22px;
        background: var(--color-blue-600);
        color: white;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 600;
        transition: background-color 200ms;
    }
    .start-game:hover {
        background: var(--color-blue-700);
    }
    button:focus-visible {
        outline: 2px solid var(--color-blue-300);
        outline-offset: 4px;
    }
    @media (max-width: 1000px) {
        .title-intro {
            gap: 32px;
        }
        .title-cover {
            --cover-height: 340px;
        }
    }
    @media (max-width: 700px) {
        .title-page {
            padding-bottom: 48px;
        }
        .title-intro {
            grid-template-columns: 1fr;
            gap: 28px;
            padding-top: 16px;
        }
        .title-cover {
            --cover-height: 280px;
        }
        h1 {
            font-size: 34px;
        }
        .description {
            font-size: 15px;
        }
    }
</style>
