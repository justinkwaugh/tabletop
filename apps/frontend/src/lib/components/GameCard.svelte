<script lang="ts">
    import { Card, Hr, Button, Modal, Spinner, type ButtonProps } from 'flowbite-svelte'
    import { AnnotationSolid } from 'flowbite-svelte-icons'
    import {
        Game,
        GameStatus,
        GameStorage,
        PlayerStatus,
        GameResult,
        GameCallKind,
        GameOutcome,
        gameOutcome,
        daysUntilStalledGameEnds,
        gameStallLevel,
        GameStallLevel,
        gamePaceOf,
        lastMoveAt,
        ownerMayDeleteGame,
        ownerMayStartEarly,
        joinedSeats,
        playerCountsText,
        stalledGameEndsAt,
        picturedChoices,
        unsuitedChoices
    } from '@tabletop/common'
    import { awaitedFromUserNonHotseat, type UserAwaited } from '$lib/utils/dashboardGames'
    import { bgStatsPlayUrl } from '$lib/utils/bgStats'
    import { browserTimeZone } from '$lib/utils/timeZones'
    import { recordedFinalScores } from '$lib/utils/gameScores'
    import { gameCardOptions, unsuitedChoiceText } from '$lib/utils/gameOptions'
    import { gameCardAppearance } from '$lib/utils/gameCardAppearance'
    import {
        activePlayerText,
        ownerName,
        playerHighlight,
        playersHostFirst,
        playerStatusDisplay
    } from '$lib/utils/player'
    import { hasPendingGameInvitation } from '$lib/utils/gameInvitation'
    import { lastMovePaceWarning, paceTexts } from '$lib/utils/gamePace'
    import { startCountdownText } from '$lib/utils/startCountdown'
    import { minuteClock, secondClock, timeSince } from '$lib/utils/clock.svelte'
    import { goto } from '$app/navigation'
    import { fade, slide } from 'svelte/transition'
    import DeleteModal from './DeleteModal.svelte'
    import GameProgressBar from './GameProgressBar.svelte'
    import CopyGameLinkButton from './CopyGameLinkButton.svelte'
    import { OptionPicture, GameEditForm } from '@tabletop/frontend-components'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { m } from '$lib/paraglide/messages'
    import { getLocale } from '$lib/paraglide/runtime'
    import RichMessage from './RichMessage.svelte'
    import { toast } from 'svelte-sonner'

    const HIGHLIGHT_CLASS = { active: 'text-orange-400', winner: 'text-blue-400', none: '' }
    const ending = { border: '!border-red-600', label: 'text-red-500', value: 'text-red-400' }
    const stallColors: Record<GameStallLevel, { border: string; label: string; value: string }> = {
        [GameStallLevel.None]: { border: '', label: '', value: '' },
        [GameStallLevel.AtRisk]: {
            border: '!border-amber-500',
            label: 'text-amber-500',
            value: 'text-amber-400'
        },
        [GameStallLevel.Ending]: ending,
        [GameStallLevel.Due]: ending
    }

    let {
        game,
        ondecline,
        onstart,
        onjoin,
        ondelete,
        onunfollow,
        expanded = false,
        class: className = ''
    }: {
        game: Game
        ondecline?: (game: Game) => void
        onjoin?: (game: Game) => void
        onstart?: (game: Game) => void
        ondelete?: (game: Game) => void
        onunfollow?: (game: Game) => void
        expanded?: boolean | 'always'
        class?: string
    } = $props()

    let { catalogService, libraryService, authorizationService, gameService, unreadChats } =
        getAppContext()
    let hasUnreadChat = $derived(unreadChats.hasUnread(game.id))
    let catalogEntry = $derived(catalogService.getEntry(game.typeId))
    let metadata = $derived(catalogEntry?.metadata)
    let thumbnailUrl = $derived(catalogEntry?.thumbnailUrl)
    let loading = $derived(catalogService.loading)
    let title = $derived(libraryService.getTitle(game.typeId))

    let editing = $state(false)
    let continuing = $state(false)
    let openingGame = $state(false)
    let canToggle = $derived(expanded !== 'always')
    let isExpanded = $derived(expanded ? true : false)

    let sessionUser = $derived(authorizationService.getSessionUser())
    let isOwnedByMe = $derived(sessionUser?.id === game.ownerId)
    let sortedPlayers = $derived(playersHostFirst(game.players, game.ownerId))

    let myPlayer = $derived(sortedPlayers.find((player) => player.userId === sessionUser?.id))
    let isMine = $derived(myPlayer !== undefined)
    let isOpen = $derived(
        game.status === GameStatus.WaitingForPlayers || game.status === GameStatus.WaitingToStart
    )

    let canJoin = $derived.by(() => {
        if (game.tournament) return false

        if (hasPendingGameInvitation(game, sessionUser?.id)) {
            return true
        }

        return (
            game.isPublic &&
            !isMine &&
            game.status === GameStatus.WaitingForPlayers &&
            openSeats > 0
        )
    })

    let canDecline = $derived(hasPendingGameInvitation(game, sessionUser?.id))

    let canLeave = $derived(
        !game.tournament &&
            isOpen &&
            !isOwnedByMe &&
            isMine &&
            myPlayer?.status === PlayerStatus.Joined
    )

    let canEdit = $derived(!game.tournament && !loading && isOwnedByMe && !game.parentId && isOpen)

    let startsEarly = $derived(
        metadata !== undefined && ownerMayStartEarly(game, metadata.minPlayers)
    )
    let canStart = $derived(
        !game.tournament &&
            isOwnedByMe &&
            (game.status === GameStatus.WaitingToStart || startsEarly)
    )
    let choicesAgainstEarlyStart = $derived(
        unsuitedChoices(catalogEntry?.configOptions ?? [], game.config, [joinedSeats(game)])
    )
    let confirmEarlyStart = $state(false)
    let canPlay = $derived(isMine && game.status === GameStatus.Started)
    let canWatch = $derived(!isMine && game.status === GameStatus.Started)
    let canRevisit = $derived(game.status === GameStatus.Finished)
    let canContinue = $derived(!loading && isMine && game.canContinue === true)
    let canDelete = $derived(
        !game.tournament &&
            (authorizationService.isAdmin || (isOwnedByMe && ownerMayDeleteGame(game)))
    )

    let canModerate = $derived(authorizationService.isAdmin && game.storage !== GameStorage.Local)

    let confirmDelete = $state(false)

    let waitingToStart = $derived(
        isOpen && !isOwnedByMe && isMine && myPlayer?.status === PlayerStatus.Joined
    )

    let autoStartAt = $derived(
        game.status === GameStatus.WaitingToStart && game.autoStartAt
            ? new Date(game.autoStartAt).getTime()
            : undefined
    )
    let autoStartText = $derived(
        autoStartAt === undefined
            ? undefined
            : startCountdownText(autoStartAt, secondClock.now.getTime())
    )

    let awaited = $derived(awaitedFromUserNonHotseat(game, sessionUser?.id))
    const AWAITED_BADGES: Record<UserAwaited, () => string> = {
        answer: m.games_card_answer_request,
        turn: m.games_card_your_turn
    }
    const AWAITED_BUTTONS: Record<UserAwaited, () => string> = {
        answer: m.games_card_answer_request,
        turn: m.games_card_take_your_turn
    }

    let currentTime = $derived(minuteClock.now)
    let stallLevel = $derived(gameStallLevel(game, currentTime))
    let stallColor = $derived(stallColors[stallLevel])

    let gamePace = $derived(paceTexts(gamePaceOf(game).pace))
    let pacedOpen = $derived(isOpen && !game.hotseat)
    let pacedStarted = $derived(game.status === GameStatus.Started && !game.hotseat)
    let hostName = $derived(pacedOpen ? ownerName(game) : undefined)
    let activePlayer = $derived(activePlayerText(game, sessionUser?.id))
    let paceWarning = $derived(pacedStarted ? lastMovePaceWarning(game, currentTime) : undefined)
    let hostTimeDifference = $derived(
        gameService.timeOffsets.hostDifferenceText(game, sessionUser?.id, currentTime)
    )
    let activePlayerLocalTime = $derived(
        gameService.timeOffsets.awaitedLocalTimeText(game, sessionUser?.id, currentTime)
    )

    let openSeats = $derived(
        game.players.reduce((acc, player) => acc + (player.status === PlayerStatus.Open ? 1 : 0), 0)
    )
    let totalSeats = $derived(game.players.length)
    let explorations = $derived(gameService.getExplorations(game.id))

    let seed = $derived.by(() => {
        if (!authorizationService.isAdmin) {
            return undefined
        }

        return game.seed
    })

    function toggleExpand(event: Event) {
        event.stopPropagation()
        isExpanded = !isExpanded
    }

    let collapsedButton = $derived.by(() => {
        if (canJoin) return 'join'
        if (canStart) return 'start'
        if (canEdit) return 'edit'
        if (canPlay || canWatch) return 'enter'
        if (canRevisit) return 'revisit'
        return undefined
    })
    let opensFromCard = $derived(
        !isExpanded && (collapsedButton === 'enter' || collapsedButton === 'revisit')
    )

    // Spreads the button's hit area over the card's top-right corner; the card's overflow clips it
    const cornerHitArea =
        'h-[20px] relative before:absolute before:-top-8 before:-right-40 before:-bottom-2 before:-left-1'

    function openFromCard(event: MouseEvent) {
        if (window.getSelection()?.isCollapsed === false) return
        playGame(event)
    }

    async function joinGame(event: Event) {
        event.stopPropagation()
        game = await gameService.joinGame(game.id)
        onjoin?.(game)
    }

    function unfollowGame(event: Event) {
        event.stopPropagation()
        onunfollow?.(game)
    }

    async function declineGame(event: Event) {
        event.stopPropagation()
        game = await gameService.declineGame(game.id)
        ondecline?.(game)
    }

    function startGame(event: Event) {
        event.stopPropagation()
        if (startsEarly) confirmEarlyStart = true
        else void beginGame()
    }

    async function beginGame() {
        confirmEarlyStart = false
        game = await gameService.startGame(game)
        await goto(`/game/${game.id}`)
        onstart?.(game)
    }

    async function openTitleModal(event: Event, open: () => void) {
        event.stopPropagation()
        const loaded = await libraryService.loadTitle(game.typeId, { priority: true })
        if (!loaded) {
            toast.error(m.games_page_load_failed())
            return
        }
        open()
    }

    function editGame(event: Event) {
        return openTitleModal(event, () => {
            editing = true
        })
    }

    function continueGame(event: Event) {
        return openTitleModal(event, () => {
            continuing = true
        })
    }

    async function onContinued(next: Game) {
        continuing = false
        if (next.status === GameStatus.Started) await goto(`/game/${next.id}`)
    }

    async function deleteGame(event: Event) {
        event.stopPropagation()
        confirmDelete = true
    }

    function onDeleteCancel() {
        confirmDelete = false
    }

    async function onDeleteConfirm() {
        confirmDelete = false
        await gameService.deleteGame(game.id)
        ondelete?.(game)
    }

    async function playGame(event: Event) {
        event.stopPropagation()
        if (openingGame) return
        openingGame = true
        try {
            await goto(`/game/${game.id}`)
        } finally {
            openingGame = false
        }
    }

    function gameResultText() {
        switch (game.result) {
            case GameResult.Win:
                return m.games_card_result_winner()
            case GameResult.Draw:
                return m.games_card_result_tied()
            case GameResult.Abandoned:
                return game.call ? m.games_card_result_no_winner() : m.games_card_result_abandoned()
            default:
                return m.games_card_result_winner()
        }
    }

    function stallText() {
        switch (stallLevel) {
            case GameStallLevel.AtRisk:
                return m.games_card_stalling()
            case GameStallLevel.Ending:
                return m.games_card_ends_in_days({
                    count: daysUntilStalledGameEnds(game, currentTime)
                })
            default:
                return m.games_card_stalled()
        }
    }

    function finishedLabel() {
        switch (game.call?.kind) {
            case GameCallKind.Called:
                return m.games_card_called()
            case GameCallKind.Conceded:
                return m.games_card_conceded()
            case GameCallKind.Stalled:
                return m.games_card_stalled()
            default:
                return m.games_card_finished()
        }
    }

    function gameResultPlayerText() {
        const myOutcome = myPlayer ? gameOutcome(game, myPlayer.id) : GameOutcome.Lost
        if (myOutcome === GameOutcome.Won) return m.games_player_you()
        if (myOutcome === GameOutcome.Tied) return m.games_card_winner_you_and_others()
        if (game.winningPlayerIds.length === 0) {
            return '-'
        } else if (game.winningPlayerIds.length === 1) {
            const winningPlayerIds = game.winningPlayerIds ?? []
            return game.players.find((p) => p.id === winningPlayerIds[0])?.name
        } else {
            return m.games_card_winners_see_below()
        }
    }

    let finalScores = $derived(recordedFinalScores(game, metadata))
    let bgStatsUrl = $derived(bgStatsPlayUrl(game, metadata, sessionUser, browserTimeZone()))
    // Once a Game has started, its table shows what it is played on.
    let pictures = $derived(
        game.status === GameStatus.WaitingForPlayers || game.status === GameStatus.WaitingToStart
            ? picturedChoices(
                  catalogEntry?.configOptions ?? [],
                  game.config ?? {},
                  catalogEntry?.choicePictures
              )
            : []
    )
    let displayableConfigs = $derived(
        gameCardOptions(game.config ?? {}, catalogEntry?.configOptions ?? [])
    )
</script>

{#snippet gameEntryButton(label: string, color: ButtonProps['color'], buttonClass: string)}
    <Button
        size="xs"
        {color}
        class={buttonClass}
        disabled={openingGame}
        aria-busy={openingGame}
        aria-label={label}
        onclick={playGame}
    >
        <span class="relative inline-flex items-center justify-center">
            <span class:invisible={openingGame}>{label}</span>
            {#if openingGame}
                <Spinner size="4" class="absolute" aria-label={m.games_card_loading_game()} />
            {/if}
        </span>
    </Button>
{/snippet}

{#snippet hostNameText(name: string)}<span class="text-gray-300">{name}</span>{/snippet}
{#snippet tournamentLink()}<a
        class="text-gray-500 underline decoration-gray-400/50 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        href={`/tournaments/${game.tournament?.tournamentId}`}
        onclick={(event) => event.stopPropagation()}>{m.games_card_tournament()}</a
    >{/snippet}

{#snippet lineBreak()}<br />{/snippet}

{#snippet hiddenText(text: string)}<span class="sr-only">{text}</span>{/snippet}

<Card
    onclick={opensFromCard ? openFromCard : undefined}
    class={`min-w-[310px] mx-2 mb-1 ${gameCardAppearance} ${stallColor.border} ${opensFromCard ? 'cursor-pointer' : ''} ${className}`}
    size="sm"
>
    <div class="flex flex-col">
        <div class="flex flex-row">
            <div class="relative shrink-0">
                {#if thumbnailUrl}
                    <img
                        class="h-[80px] w-[80px] object-contain"
                        alt={m.games_card_cover_alt()}
                        src={thumbnailUrl}
                    />
                {:else if loading}
                    <div
                        class="cover-skeleton h-[80px] w-[80px] rounded-md"
                        aria-hidden="true"
                    ></div>
                {:else}
                    <div class="h-[80px] w-[80px]"></div>
                {/if}
                {#if hasUnreadChat}
                    <span
                        class="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow-sm ring-2 ring-gray-800"
                        title={m.games_card_unread_chat()}
                    >
                        <AnnotationSolid class="h-3 w-3" aria-hidden="true" />
                        <span class="sr-only">{m.games_card_unread_chat()}</span>
                    </span>
                {/if}
            </div>
            <div class="min-w-0 pl-4 pr-2 py-0 w-full">
                <div class="flex flex-col justify-between h-full">
                    <div class="flex flex-row justify-between items-start pb-2">
                        <div class="flex min-w-0 flex-col justify-end items-start">
                            <h1 class="text-lg font-light text-left dark:text-gray-200 leading-5">
                                {game.name}
                            </h1>
                            {#if pacedStarted}
                                <div class="mt-0.5 max-w-full truncate text-xs text-gray-400">
                                    {gamePace.line()}{#if game.tournament}{' · '}{@render tournamentLink()}{/if}
                                </div>
                            {:else if hostName}
                                <div class="mt-0.5 flex max-w-full min-w-0 text-xs text-gray-400">
                                    <span class="truncate" title={hostName}
                                        ><RichMessage
                                            parts={m.games_card_hosted_by.parts({ name: hostName })}
                                            markup={{ host: hostNameText }}
                                        /></span
                                    >{#if hostTimeDifference}<span class="shrink-0 whitespace-pre"
                                            >{' · '}{hostTimeDifference}</span
                                        >{/if}{#if game.tournament}<span
                                            class="shrink-0 whitespace-pre"
                                            >{' · '}{@render tournamentLink()}</span
                                        >{/if}
                                </div>
                            {:else if game.tournament}
                                <div class="mt-1 text-xs">{@render tournamentLink()}</div>
                            {/if}
                        </div>
                        <div class="ms-2 flex shrink-0 items-center gap-1">
                            <CopyGameLinkButton {game} />
                            {#if !isExpanded}
                                <div class="text-nowrap">
                                    {#if collapsedButton === 'join'}
                                        <Button
                                            size="xs"
                                            color="green"
                                            class={cornerHitArea}
                                            onclick={joinGame}>{m.games_card_join()}</Button
                                        >
                                    {:else if collapsedButton === 'start'}
                                        <Button
                                            size="xs"
                                            color="primary"
                                            class={cornerHitArea}
                                            onclick={startGame}>{m.games_card_start()}</Button
                                        >
                                    {:else if collapsedButton === 'edit'}
                                        <Button
                                            size="xs"
                                            color="blue"
                                            class={cornerHitArea}
                                            onclick={editGame}>{m.games_card_edit()}</Button
                                        >
                                    {:else if collapsedButton === 'enter'}
                                        {@render gameEntryButton(
                                            awaited
                                                ? AWAITED_BADGES[awaited]()
                                                : canPlay
                                                  ? m.games_card_enter()
                                                  : m.games_card_watch(),
                                            awaited ? 'yellow' : 'primary',
                                            'h-[20px]'
                                        )}
                                    {:else if collapsedButton === 'revisit'}
                                        {@render gameEntryButton(
                                            m.games_card_revisit(),
                                            'light',
                                            'h-[20px] dark:text-gray-200'
                                        )}
                                    {/if}
                                    {#if canContinue}
                                        <Button
                                            size="xs"
                                            color="blue"
                                            class="h-[20px] ms-1"
                                            onclick={continueGame}>{m.games_card_continue()}</Button
                                        >
                                    {/if}
                                </div>
                                {#if waitingToStart && !autoStartText}
                                    <div class="text-xs text-right text-gray-400">
                                        <RichMessage
                                            parts={m.games_card_waiting_to_start.parts()}
                                            markup={{ break: lineBreak }}
                                        />
                                    </div>
                                {/if}
                            {/if}
                            {#if autoStartText}
                                <div class="text-xs text-right text-nowrap text-gray-400">
                                    {autoStartText}
                                </div>
                            {/if}
                        </div>
                    </div>
                    {#if game.status === GameStatus.Started && game.progress}
                        <GameProgressBar progress={game.progress} class="pb-1.5" />
                    {/if}
                    <div class="flex flex-row justify-between items-start text-white">
                        {#if game.status === GameStatus.Started}
                            <div class="flex min-w-0 flex-col justify-start items-start">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {m.games_card_active_player()}
                                </div>
                                <div class="flex max-w-full min-w-0 text-xs">
                                    <span class="truncate text-orange-400" title={activePlayer}
                                        >{activePlayer}</span
                                    >{#if activePlayerLocalTime}<span
                                            class="shrink-0 whitespace-pre text-gray-400"
                                            >{' · '}{activePlayerLocalTime}</span
                                        >{/if}
                                </div>
                            </div>
                        {:else if game.status === GameStatus.Finished}
                            <div class="flex flex-col justify-start items-start">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {gameResultText()}
                                </div>
                                <div class="text-xs text-blue-400">
                                    {gameResultPlayerText()}
                                </div>
                            </div>
                        {:else}
                            <div class="flex flex-col justify-start items-start">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {metadata?.name ?? (loading ? '' : m.games_card_unknown_game())}
                                </div>
                                <div class="text-xs text-gray-400">
                                    {game.playerCounts
                                        ? m.games_card_player_counts({
                                              counts: playerCountsText(
                                                  game.playerCounts,
                                                  getLocale()
                                              )
                                          })
                                        : m.games_card_seat_count({ count: totalSeats })}
                                </div>
                            </div>
                        {/if}
                        {#if pacedOpen}
                            <div class="flex flex-col justify-center items-center">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {m.games_card_pace()}
                                </div>
                                <div class="text-xs text-nowrap text-gray-400">
                                    {gamePace.summary()}
                                </div>
                            </div>
                        {/if}
                        {#if game.hotseat}
                            <div class="flex flex-col justify-center items-end">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {m.games_card_mode()}
                                </div>
                                <div class="text-xs text-green-400">{m.games_card_hotseat()}</div>
                            </div>
                        {:else if game.status === GameStatus.Started && stallLevel !== GameStallLevel.None}
                            <div
                                class="flex flex-col justify-center items-end"
                                title={m.games_card_stall_deadline({
                                    date: stalledGameEndsAt(game).toLocaleDateString(getLocale())
                                })}
                            >
                                <div
                                    class={stallColor.label}
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {stallText()}
                                </div>
                                <div class="text-xs {stallColor.value}">
                                    {timeSince(lastMoveAt(game))}
                                </div>
                            </div>
                        {:else if game.status === GameStatus.Started}
                            <div class="ms-3 flex shrink-0 flex-col justify-center items-end">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {m.games_card_last_action()}
                                </div>
                                <div
                                    class="text-xs text-nowrap {paceWarning
                                        ? 'text-amber-400'
                                        : 'text-gray-400'}"
                                    title={paceWarning}
                                >
                                    {#if paceWarning}<RichMessage
                                            parts={m.games_card_time_with_pace_warning.parts({
                                                time: timeSince(lastMoveAt(game)),
                                                warning: paceWarning
                                            })}
                                            markup={{ hidden: hiddenText }}
                                        />{:else}{timeSince(lastMoveAt(game))}{/if}
                                </div>
                            </div>
                        {:else if game.status === GameStatus.Finished}
                            <div class="flex flex-col justify-center items-end">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {finishedLabel()}
                                </div>
                                {#if game.finishedAt}
                                    <div class="text-xs text-gray-400">
                                        {timeSince(new Date(game.finishedAt))}
                                    </div>
                                {/if}
                            </div>
                        {:else if isOpen}
                            <div class="flex flex-col justify-center items-end">
                                <div
                                    class="text-gray-600"
                                    style="font-size:.7rem; line-height:.8rem"
                                >
                                    {m.games_card_open_seats()}
                                </div>
                                <div class="text-xs text-gray-400">
                                    {#if openSeats === 0}
                                        {m.games_card_open_seats_none()}
                                    {:else}
                                        {openSeats}
                                    {/if}
                                </div>
                            </div>
                        {/if}
                    </div>
                </div>
            </div>
        </div>
        {#if displayableConfigs.length > 0}
            <div class="p-2 flex flex-col text-xs text-gray-400">
                <Hr class="mt-1 mb-1" />
                {#each displayableConfigs as option, i (i)}
                    <div class="flex flex-row justify-between">
                        <div>{option.name}</div>
                        <div>{option.value}</div>
                    </div>
                {/each}
                <Hr class="mt-1 mb-1" />
            </div>
        {/if}
        {#if isExpanded}
            <div
                class="pt-4 ps-4 pe-4 text-gray-400"
                in:slide={{ axis: 'y', duration: 400 }}
                out:slide={{ axis: 'y', duration: 400 }}
            >
                <div in:fade={{ duration: 400 }} out:fade={{ duration: 75 }}>
                    {#each pictures as { name, picture } (picture.url)}
                        <div class="mb-4"><OptionPicture {picture} {name} /></div>
                    {/each}
                    <div class="flex flex-col text-sm">
                        <div class="flex flex-row justify-between">
                            <div class="text-xs font-semibold">
                                {m.games_card_players_heading()}
                            </div>
                            {#if finalScores}
                                <div class="text-xs font-semibold">
                                    {m.games_card_score_heading()}
                                </div>
                            {/if}
                        </div>
                        <Hr class="mt-1 mb-1" />
                        {#each sortedPlayers as player (player.id)}
                            <div class="flex flex-row justify-between gap-3">
                                <div
                                    class={HIGHLIGHT_CLASS[
                                        playerHighlight(game, player.id) ?? 'none'
                                    ]}
                                >
                                    {player.name ?? ''}
                                </div>
                                {#if game.status === GameStatus.Finished}
                                    {#if finalScores}
                                        <div class="shrink-0 text-right tabular-nums">
                                            {finalScores[player.id] ?? '—'}
                                        </div>
                                    {/if}
                                {:else}
                                    <div>
                                        {game.hotseat
                                            ? m.games_card_player_local()
                                            : playerStatusDisplay(player, game.ownerId)}
                                    </div>
                                {/if}
                            </div>
                        {/each}
                    </div>
                    {#if explorations.length > 0}
                        <div class="flex flex-col text-sm mt-4">
                            <div class="flex flex-row justify-between">
                                <div class="text-xs font-semibold">
                                    {m.games_card_explorations_heading()}
                                </div>
                            </div>
                            <Hr class="mt-1 mb-1" />
                            {#each explorations as exploration (exploration.id)}
                                <div class="flex flex-row justify-between items-center">
                                    <div>
                                        {exploration.name ?? ''}
                                    </div>
                                    <div></div>
                                </div>
                            {/each}
                        </div>
                    {/if}

                    {#if canJoin || canStart || canEdit || canDecline || canLeave || canPlay || canWatch || canContinue || canRevisit || onunfollow || canDelete || canModerate || bgStatsUrl}
                        <Hr class="mt-1 mb-1" />
                        <div
                            class="pt-4 pb-0 flex flex-row flex-wrap gap-y-2 justify-center items-middle text-white"
                        >
                            {#if canDecline}
                                <Button size="xs" color="red" class="mx-2" onclick={declineGame}
                                    >{m.games_card_decline()}</Button
                                >
                            {/if}
                            {#if canLeave}
                                <Button size="xs" color="red" class="mx-2" onclick={declineGame}
                                    >{m.games_card_leave()}</Button
                                >
                            {/if}
                            {#if canJoin}
                                <Button size="xs" color="green" class="mx-2" onclick={joinGame}
                                    >{m.games_card_join()}</Button
                                >
                            {/if}
                            {#if canEdit}
                                <Button size="xs" color="blue" class="mx-2" onclick={editGame}
                                    >{m.games_card_edit_game()}</Button
                                >
                            {/if}
                            {#if canStart}
                                <Button size="xs" color="primary" class="mx-2" onclick={startGame}
                                    >{m.games_card_start_game()}</Button
                                >
                            {/if}
                            {#if canPlay || canWatch}
                                {@render gameEntryButton(
                                    awaited
                                        ? AWAITED_BUTTONS[awaited]()
                                        : canPlay
                                          ? m.games_card_play_game()
                                          : m.games_card_watch_game(),
                                    awaited ? 'yellow' : 'primary',
                                    'mx-2'
                                )}
                            {/if}
                            {#if canContinue}
                                <Button size="xs" color="blue" class="mx-2" onclick={continueGame}
                                    >{m.games_card_continue()}</Button
                                >
                            {/if}
                            {#if canRevisit}
                                {@render gameEntryButton(
                                    m.games_card_revisit(),
                                    'light',
                                    'mx-2 dark:text-gray-200'
                                )}
                            {/if}
                            {#if onunfollow}
                                <Button size="xs" color="light" class="mx-2" onclick={unfollowGame}
                                    >{m.games_card_unfollow()}</Button
                                >
                            {/if}
                            {#if bgStatsUrl}
                                <Button
                                    size="xs"
                                    color="light"
                                    class="mx-2"
                                    href={bgStatsUrl}
                                    onclick={(event) => event.stopPropagation()}
                                    >{m.nav_log_to_bg_stats()}</Button
                                >
                            {/if}
                            {#if canModerate}
                                <Button
                                    size="xs"
                                    color="light"
                                    class="mx-2"
                                    href={`/admin/moderate/${game.id}`}
                                    onclick={(event) => event.stopPropagation()}>Moderate</Button
                                >
                            {/if}
                            {#if canDelete}
                                <Button size="xs" color="red" class="mx-2" onclick={deleteGame}
                                    >{m.games_card_delete()}</Button
                                >
                            {/if}
                        </div>
                    {/if}
                    {#if seed}
                        <div
                            class="mt-4 flex flex-row justify-center items-center text-nowrap text-center mb-1 sm:mb-0 max-w-[320px] dark:text-gray-400 font-mono text-xs overflow-clip text-ellipsis"
                            style=""
                        >
                            <span class="font-semibold">SEED</span>: {seed}
                        </div>
                    {/if}
                    {#if authorizationService.showDebug}
                        <div class="pt-2 text-xs">{game.id}</div>
                    {/if}
                </div>
            </div>
        {/if}

        <div
            class="relative flex flex-row justify-center items-center text-center dark:text-gray-700 -mt-1"
        >
            {#if canToggle}
                <!-- Reaches past the card's padding to its edges; the card's overflow clips it -->
                <button
                    type="button"
                    class="peer absolute -inset-x-8 top-3 -bottom-8 cursor-pointer focus-visible:bg-white/5 focus-visible:outline-none"
                    aria-label={isExpanded
                        ? m.games_card_hide_details()
                        : m.games_card_show_details()}
                    aria-expanded={isExpanded}
                    onclick={toggleExpand}
                ></button>
            {/if}
            {#if !isExpanded}
                <svg
                    in:fade={{ duration: 75, delay: 400 }}
                    class="w-[30px] h-[30px] peer-hover:dark:text-gray-200 peer-focus-visible:dark:text-gray-200"
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    fill="none"
                    viewBox="0 0 18 18"
                >
                    <path
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="m8 10 4 4 4-4"
                    ></path>
                </svg>
            {:else}
                <svg
                    in:fade={{ duration: 75, delay: 400 }}
                    class="w-[30px] h-[30px] peer-hover:dark:text-gray-200 peer-focus-visible:dark:text-gray-200"
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    fill="none"
                    viewBox="0 0 18 18"
                >
                    <path
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="m13 14-4-4-4 4"
                    ></path>
                </svg>
            {/if}
        </div>
    </div></Card
>
{#if confirmDelete}
    <DeleteModal bind:open={confirmDelete} oncancel={onDeleteCancel} onconfirm={onDeleteConfirm} />
{/if}

{#if confirmEarlyStart}
    <Modal
        bind:open={confirmEarlyStart}
        size="xs"
        outsideclose
        onclick={(e) => e.stopPropagation()}
    >
        {#each choicesAgainstEarlyStart as choice (choice.optionId)}
            <p class="font-medium text-gray-200">{unsuitedChoiceText(choice)}</p>
        {:else}
            <p class="font-medium text-gray-200">
                {m.games_card_start_early_question({
                    joined: joinedSeats(game),
                    seats: totalSeats
                })}
            </p>
            <p class="mt-2 text-sm text-gray-400">{m.games_card_start_early_detail()}</p>
        {/each}
        <div class="mt-4 flex justify-end gap-2">
            <Button size="sm" color="light" onclick={() => (confirmEarlyStart = false)}
                >{choicesAgainstEarlyStart.length > 0 ? m.close() : m.cancel()}</Button
            >
            {#if choicesAgainstEarlyStart.length === 0}
                <Button size="sm" color="primary" onclick={beginGame}
                    >{m.games_card_start_game()}</Button
                >
            {/if}
        </div>
    </Modal>
{/if}

{#if editing && title}
    <Modal
        bind:open={editing}
        size="xs"
        autoclose={false}
        class="w-full"
        outsideclose
        dismissable={false}
        onclick={(e) => e.stopPropagation()}
    >
        <GameEditForm
            {game}
            {title}
            oncancel={() => (editing = false)}
            onsave={(game) => (editing = false)}
        />
    </Modal>
{/if}

{#if continuing && title}
    <Modal
        bind:open={continuing}
        size="xs"
        autoclose={false}
        class="w-full"
        outsideclose
        dismissable={false}
        onclick={(e) => e.stopPropagation()}
    >
        <GameEditForm
            continueFrom={game}
            {title}
            oncancel={() => (continuing = false)}
            onsave={onContinued}
        />
    </Modal>
{/if}

<style>
    .cover-skeleton {
        background: linear-gradient(
                100deg,
                transparent 30%,
                rgb(255 255 255 / 0.12) 50%,
                transparent 70%
            )
            rgb(255 255 255 / 0.06);
        background-size: 200% 100%;
        animation: cover-shimmer 1.4s ease-in-out infinite;
    }

    @keyframes cover-shimmer {
        from {
            background-position: 150% 0;
        }
        to {
            background-position: -50% 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .cover-skeleton {
            animation: none;
        }
    }
</style>
