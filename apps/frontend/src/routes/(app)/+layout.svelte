<script lang="ts">
    import '../../app.css'
    import { nextTurnGame, otherTurnGames } from '$lib/utils/dashboardGames'
    import {
        Navbar,
        NavBrand,
        Button,
        Dropdown,
        DropdownHeader,
        DropdownDivider,
        DropdownItem,
        Modal,
        Banner,
        NavUl,
        NavLi,
        Toggle,
        Heading,
        Alert,
        DropdownGroup,
        Tooltip
    } from 'flowbite-svelte'
    import darkLogo from '$lib/components/images/dark-logo.png'
    import { afterNavigate, goto, onNavigate, replaceState } from '$app/navigation'
    import { page } from '$app/state'
    import LoginPanel, { loginViewTitles, type LoginView } from '$lib/components/LoginPanel.svelte'
    import AuthModal from '$lib/components/AuthModal.svelte'
    import BugReportModal from '$lib/components/BugReportModal.svelte'
    import TurnFavicon from '$lib/components/TurnFavicon.svelte'
    import CallGameModal from '$lib/components/CallGameModal.svelte'
    import ReportContentModal from '$lib/components/ReportContentModal.svelte'
    import { contentReport } from '$lib/stores/contentReport.svelte'
    import { callGameOffer } from '$lib/utils/callGameOffer'
    import { bgStatsPlayUrl } from '$lib/utils/bgStats'
    import { getAppContext as getSiteContext } from '$lib/stores/appContext.svelte'
    import PreferencesPanel from '$lib/components/PreferencesPanel.svelte'
    import LanguageMenu from '$lib/components/LanguageMenu.svelte'
    import AccountAvatar from '$lib/components/AccountAvatar.svelte'
    import { setLoginModal } from '$lib/stores/loginModal'
    import { broadcastLogout, onLogoutBroadcast } from '$lib/utils/logoutChannel'
    import { onDiscordAuthorizationResult } from '$lib/utils/discordAuthorization'
    import ReauthenticationPrompt from '$lib/components/ReauthenticationPrompt.svelte'
    import { reauthentication } from '$lib/stores/reauthentication.svelte'
    import { onMount } from 'svelte'
    import { fromStore } from 'svelte/store'
    import {
        UserStatus,
        getTitleMaturity,
        TitleMaturity,
        findPlayerForUserId
    } from '@tabletop/common'
    import {
        VersionChange,
        GameEditForm,
        getAppContext,
        attachGlobalCssVarFromRect
    } from '@tabletop/frontend-components'
    import { toast } from 'svelte-sonner'
    import { followFailureMessage } from '$lib/services/followedGames.svelte'
    import { onceMounted } from '$lib/components/RunOnceMounted.svelte'
    import { adminTabPath } from '$lib/utils/adminPaths'
    import { gameHeading } from '$lib/utils/libraryTitles'
    import { m } from '$lib/paraglide/messages'
    import {
        BellSolid,
        BookmarkOutline,
        BookmarkSolid,
        DownloadOutline,
        HeartOutline,
        RefreshOutline
    } from 'flowbite-svelte-icons'
    import {
        isInstalledApp,
        pwaInstallPrompt,
        registerPwaInstallPrompt
    } from '$lib/stores/pwaInstallPrompt.svelte.js'

    let {
        api,
        authorizationService,
        gameService,
        notificationService,
        visibilityService,
        libraryService,
        manifestService,
        chatService
    } = getAppContext()
    let titlesById = $derived(libraryService.titlesById)
    let loading = $derived(libraryService.loading)

    let { children } = $props()

    let sessionUser = $derived(authorizationService.getSessionUser())
    let otherTurnCount = $derived(
        gameService.currentGameSession
            ? otherTurnGames(
                  gameService.activeGames,
                  gameService.currentGameSession.primaryGame.id,
                  sessionUser?.id
              ).length
            : 0
    )
    let nextGame = $derived(
        gameService.currentGameSession
            ? nextTurnGame(
                  gameService.activeGames,
                  gameService.currentGameSession.primaryGame.id,
                  sessionUser?.id
              )
            : undefined
    )
    // The header hides About Us in a game, so the menu carries it on desktop too.
    let aboutMenuClass = $derived(gameService.currentGameSession ? '' : 'md:hidden')
    let bugReportSession = $derived(
        sessionUser &&
            gameService.currentGameSession &&
            (authorizationService.isAdmin ||
                findPlayerForUserId(gameService.currentGameSession.primaryGame, sessionUser.id))
            ? gameService.currentGameSession
            : undefined
    )
    const siteGameService = getSiteContext().gameService
    let bgStatsUrl = $derived.by(() => {
        const session = gameService.currentGameSession
        if (!session) return undefined
        const game = siteGameService.cachedGame(session.primaryGame.id) ?? session.primaryGame
        return bgStatsPlayUrl(game, titlesById[game.typeId]?.info.metadata, sessionUser)
    })
    let callOffer = $derived.by(() => {
        const session = gameService.currentGameSession
        if (!session || !sessionUser) return undefined
        const game = siteGameService.cachedGame(session.primaryGame.id)
        return callGameOffer(
            game ?? session.primaryGame,
            sessionUser.id,
            titlesById[session.primaryGame.typeId]?.info.clientCapabilities ?? []
        )
    })
    let reportGame = $derived.by(() => {
        const session = gameService.currentGameSession
        if (!sessionUser || !session || session.primaryGame.hotseat) return undefined
        return siteGameService.cachedGame(session.primaryGame.id) ?? session.primaryGame
    })
    const followedGames = getSiteContext().followedGames
    const unreadChats = getSiteContext().unreadChats
    const showDashboardUnreadBadge = $derived(
        unreadChats.hasUnreadGames && page.url.pathname !== '/dashboard'
    )
    let followableGame = $derived.by(() => {
        const game = gameService.currentGameSession?.primaryGame
        return game && followedGames.canToggle(game) ? game : undefined
    })
    let following = $derived(
        followableGame !== undefined && followedGames.isFollowing(followableGame.id)
    )
    $effect(() => {
        if (gameService.currentGameSession && sessionUser) {
            followedGames.loadOnce().catch((error) => {
                console.error('Error loading followed games', error)
            })
        }
    })
    $effect(() => {
        if (sessionUser?.status === UserStatus.Active) {
            unreadChats.loadOnce().catch((error) => {
                console.error('Error loading unread chats', error)
            })
        }
    })
    function toggleFollowing() {
        if (!followableGame) return
        followedGames
            .toggle(followableGame)
            .catch((error) => toast.error(followFailureMessage(error)))
    }
    let accountMenuOpen = $state(false)
    let showCallGame = $state(false)
    let showBugReport = $state(false)
    let showPreferences = $state(false)
    let showCreateGameModel = $state(false)
    let showCancelPrompt = $state(false)
    let showLoginModal = $state(false)
    let loginView = $state<LoginView>('signin')
    let isInstalledPwa = $state(false)
    let showPwaRefresh = $derived(
        isInstalledPwa && api.versionChange === VersionChange.MinorUpgrade
    )
    let canInstallPwa = $derived(pwaInstallPrompt.available)

    const PREFERENCES_LINK_PARAMETER = 'preferences'

    const openLoginModal = setLoginModal((view: LoginView = 'signin') => {
        loginView = view
        showLoginModal = true
    })

    afterNavigate(({ to }) => {
        contentReport.close()
        showLoginModal = false
        showCallGame = false
        showBugReport = false
        showPreferences = false
        if (to?.url.searchParams.has(PREFERENCES_LINK_PARAMETER)) openLinkedPreferences(to.url)
    })

    function openLinkedPreferences(url: URL) {
        const withoutParameter = new URL(url)
        withoutParameter.searchParams.delete(PREFERENCES_LINK_PARAMETER)
        replaceState(withoutParameter, {})
        if (authorizationService.getSessionUser()) showPreferences = true
        else openLoginModal()
    }

    function selectTransitionCover(titleId: string | undefined) {
        for (const cover of document.querySelectorAll<HTMLImageElement>('img[data-game-cover]')) {
            cover.style.viewTransitionName =
                cover.dataset.gameCover === titleId ? `game-cover-${titleId}` : 'none'
        }
    }

    onNavigate((navigation) => {
        reauthentication.cancel()
        const from = navigation.from?.url.pathname
        const to = navigation.to?.url.pathname
        const libraryMove =
            (from === '/' && to === '/library') ||
            (from?.startsWith('/library') && to?.startsWith('/library'))
        if (
            !libraryMove ||
            !document.startViewTransition ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        )
            return

        const titleId = navigation.to?.params?.titleId ?? navigation.from?.params?.titleId
        selectTransitionCover(titleId)
        return new Promise<void>((resolve) => {
            const transition = document.startViewTransition(async () => {
                resolve()
                await navigation.complete
                selectTransitionCover(titleId)
            })
            void transition.finished.catch(() => {})
        })
    })

    let currentGameState = $derived.by(() => {
        const state = gameService.currentGameSession?.bridge.gameState
        return state ? fromStore(state) : undefined
    })
    let reproductionSeed = $derived(currentGameState?.current?.masterSeed)

    let seed = $derived.by(() => {
        if (!gameService.currentGameSession) {
            return undefined
        }

        const game = gameService.currentGameSession.primaryGame

        if (!authorizationService.canUseDeveloperTools) {
            return undefined
        }

        return reproductionSeed ?? game.seed
    })

    let gameLogicVersion = $derived.by(() => {
        if (!gameService.currentGameSession) {
            return undefined
        }

        const game = gameService.currentGameSession.primaryGame
        return manifestService.getLogicVersion(game.typeId)
    })

    let gameUiVersion = $derived.by(() => {
        if (!gameService.currentGameSession) {
            return undefined
        }

        const game = gameService.currentGameSession.primaryGame
        return manifestService.getUiVersion(game.typeId)
    })

    let currentDefinition = $derived.by(() => {
        if (!gameService.currentGameSession) {
            return undefined
        }

        return titlesById[gameService.currentGameSession.primaryGame.typeId]
    })

    let currentMaturity = $derived(
        currentDefinition
            ? getTitleMaturity(currentDefinition.info.metadata)
            : TitleMaturity.Released
    )

    async function onLogout() {
        reauthentication.cancel()
        await authorizationService.logout()
    }

    onLogoutBroadcast(() => {
        void onLogout()
    })

    async function logout() {
        void onLogout()
        broadcastLogout()
    }

    async function gotoProfile() {
        await goto('/profile')
    }

    function openPreferences() {
        showCancelPrompt = false
        showPreferences = true
    }

    async function gotoNotifications() {
        showCancelPrompt = false
        await goto('/notifications')
    }

    async function gotoAdmin() {
        showCancelPrompt = false
        await goto(adminTabPath('users'))
    }

    async function gotoDashboard() {
        await goto('/dashboard')
    }

    async function gotoAbout() {
        await goto('/about')
    }

    async function gotoPayItForward() {
        await goto('/pay-it-forward')
    }

    async function installPwa() {
        await pwaInstallPrompt.prompt()
    }

    function setAdminCapabilities(event: Event) {
        if (!(event.currentTarget instanceof HTMLInputElement)) {
            return
        }

        gameService.currentGameSession?.bridge.setChosenAdminPlayerId(undefined)
        authorizationService.adminCapabilitiesEnabled = event.currentTarget.checked
    }

    function createGame() {
        if (loading) {
            toast.info(m.loading_game_library())
            return
        }
        showCreateGameModel = true
    }

    async function closeCreateModal() {
        showCreateGameModel = false
    }

    async function onGameCreate() {
        await closeCreateModal()
        notificationService.showPrompt()
    }

    onDiscordAuthorizationResult((result) => {
        if (result.outcome !== 'success') {
            return
        }
        if (result.purpose === 'login') {
            void authorizationService.onLogin(result.user)
        } else if (result.purpose === 'link') {
            authorizationService.setSessionUser(result.user)
        }
    })

    async function requestNotificationPermission() {
        notificationService.hidePrompt()
        await notificationService.requestWebNotificationPermission()
    }

    async function dismissPrompt() {
        notificationService.hidePrompt()
        showCancelPrompt = true
    }

    onMount(() => {
        registerPwaInstallPrompt()
        isInstalledPwa = isInstalledApp()
        notificationService.onMounted()
        visibilityService.setDocument(document)
        if (/mobile/i.test(navigator.userAgent ?? '') && !location.hash) {
            window.scrollTo(0, 1)
        }
    })

    $effect(() => {
        const versionChange = api.versionChange
        switch (versionChange) {
            case VersionChange.MajorUpgrade:
            case VersionChange.Rollback:
                console.log('Major upgrade detected')
                onceMounted(() => {
                    toast.warning(m.site_updated_refreshing(), {
                        duration: Number.POSITIVE_INFINITY,
                        classes: {
                            closeButton: 'hidden'
                        }
                    })
                    setTimeout(() => {
                        location.reload()
                    }, 5000)
                })
                break
            case VersionChange.MinorUpgrade:
                console.log('Minor upgrade detected')
                onceMounted(() => {
                    toast.info(m.site_updated_refresh_when_ready(), {
                        duration: Number.POSITIVE_INFINITY
                    })
                })
                break
            default:
                break
        }
    })
</script>

{#snippet gameName()}
    {#if gameService.currentGameSession}
        <Heading
            class="text-nowrap text-center mt-2 sm:mt-0 dark:text-gray-200 font-medium tight overflow-clip text-ellipsis"
            style=""
            tag="h4"
            >{gameHeading(
                currentMaturity,
                gameService.currentGameSession.primaryGame.name
            )}</Heading
        >
    {/if}
{/snippet}

{#snippet gameSeed()}
    {#if seed !== undefined}
        <div class="text-center mb-2 sm:mb-0 max-w-[320px] dark:text-gray-400 text-xs">
            <div>{reproductionSeed !== undefined ? 'Reproduction seed' : 'Public seed'}</div>
            <div class="font-mono break-all select-all">{seed}</div>
        </div>
    {/if}
{/snippet}

<div
    class:game-session-header={!!gameService.currentGameSession}
    class:mobile-game-header={!!gameService.currentGameSession || showPwaRefresh || canInstallPwa}
    {@attach attachGlobalCssVarFromRect('--app-navbar-height')}
>
    <Navbar
        fluid={true}
        class="site-navbar {currentMaturity !== TitleMaturity.Released
            ? 'dark:bg-red-900'
            : 'dark:bg-gray-800'} "
    >
        <div class="flex flex-col w-full">
            <div class="flex flex-row justify-between items-center w-full">
                <div class="header-brand flex flex-1 min-w-0 items-center">
                    <NavBrand href={sessionUser ? '/library' : '/'} class="shrink-0 cursor-pointer">
                        <img src={darkLogo} alt="Board Together" class="full-logo h-8 w-auto" />
                        <img
                            src="/android-chrome-192x192.png"
                            alt="Board Together"
                            class="game-logo"
                        />
                    </NavBrand>

                    <div
                        class="header-title hidden sm:block min-w-0 rounded-lg py-2 px-2 md:px-4 ml-4"
                    >
                        {@render gameName()}
                    </div>
                </div>
                <div class="header-actions flex shrink-0 items-center">
                    <div class="header-links flex items-center gap-3 mr-4">
                        <a
                            href="/about"
                            class="about-link hidden md:inline-flex text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                        >
                            {m.nav_about_us()}
                        </a>
                        <a
                            id="pay-it-forward-link"
                            href="/pay-it-forward"
                            class="hidden md:inline-flex items-center gap-1.5 text-sm font-medium text-amber-800 hover:text-amber-900 dark:text-[#f2dfae] dark:hover:text-[#fbefcf]"
                        >
                            <HeartOutline class="h-5 w-5" />
                            <span class="pay-it-forward-label">{m.nav_pay_it_forward()}</span>
                        </a>
                        <Tooltip triggeredBy="#pay-it-forward-link" placement="bottom" class="z-50">
                            {m.nav_pay_it_forward_tooltip()}
                        </Tooltip>
                        <div class="header-icons flex items-center gap-3">
                            <a
                                href="/pay-it-forward"
                                class="pay-it-forward-icon inline-flex md:hidden items-center leading-none text-amber-600 hover:text-amber-700 dark:text-[#f2dfae] dark:hover:text-[#fbefcf]"
                            >
                                <span class="sr-only">{m.nav_pay_it_forward()}</span>
                                <HeartOutline class="h-6 w-6" />
                            </a>
                            <a
                                href="https://github.com/justinkwaugh/tabletop"
                                target="_blank"
                                rel="noreferrer"
                                class="community-link hidden md:inline-flex items-center leading-none"
                            >
                                <span class="sr-only">GitHub</span>
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    preserveAspectRatio="xMidYMid meet"
                                    class="h-5 w-5 block text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                                    fill="currentColor"
                                >
                                    <path
                                        d="M12 .5C5.65.5.5 5.77.5 12.26c0 5.2 3.44 9.6 8.21 11.17.6.12.82-.27.82-.6 0-.3-.01-1.1-.02-2.16-3.34.74-4.04-1.65-4.04-1.65-.55-1.42-1.34-1.8-1.34-1.8-1.09-.77.08-.76.08-.76 1.2.09 1.83 1.26 1.83 1.26 1.08 1.89 2.84 1.35 3.53 1.03.11-.8.42-1.35.77-1.66-2.67-.31-5.47-1.36-5.47-6.05 0-1.34.46-2.43 1.22-3.29-.12-.31-.53-1.56.12-3.26 0 0 1-.33 3.3 1.26.96-.27 1.98-.4 3-.41 1.02.01 2.05.14 3 .41 2.3-1.6 3.3-1.26 3.3-1.26.65 1.7.24 2.95.12 3.26.76.86 1.22 1.95 1.22 3.29 0 4.7-2.81 5.74-5.49 6.04.43.38.82 1.13.82 2.28 0 1.64-.01 2.96-.01 3.36 0 .33.22.72.83.6 4.77-1.57 8.2-5.97 8.2-11.17C23.5 5.77 18.35.5 12 .5z"
                                    ></path>
                                </svg>
                            </a>
                            <a
                                href="https://discord.gg/5ggK5VGGvA"
                                target="_blank"
                                rel="noreferrer"
                                class="community-link inline-flex items-center leading-none"
                            >
                                <span class="sr-only">Discord</span>
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 -28.5 256 256"
                                    preserveAspectRatio="xMidYMid meet"
                                    class="h-5 w-5 block text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                                    fill="currentColor"
                                >
                                    <path
                                        d="M216.856339,16.5966031 C200.285002,8.84328665 182.566144,3.2084988 164.041564,0 C161.766523,4.11318106 159.108624,9.64549908 157.276099,14.0464379 C137.583995,11.0849896 118.072967,11.0849896 98.7430163,14.0464379 C96.9108417,9.64549908 94.1925838,4.11318106 91.8971895,0 C73.3526068,3.2084988 55.6133949,8.86399117 39.0420583,16.6376612 C5.61752293,67.146514 -3.4433191,116.400813 1.08711069,164.955721 C23.2560196,181.510915 44.7403634,191.567697 65.8621325,198.148576 C71.0772151,190.971126 75.7283628,183.341335 79.7352139,175.300261 C72.104019,172.400575 64.7949724,168.822202 57.8887866,164.667963 C59.7209612,163.310589 61.5131304,161.891452 63.2445898,160.431257 C105.36741,180.133187 151.134928,180.133187 192.754523,160.431257 C194.506336,161.891452 196.298154,163.310589 198.110326,164.667963 C191.183787,168.842556 183.854737,172.420929 176.223542,175.320965 C180.230393,183.341335 184.861538,190.991831 190.096624,198.16893 C211.238746,191.588051 232.743023,181.531619 254.911949,164.955721 C260.227747,108.668201 245.831087,59.8662432 216.856339,16.5966031 Z M85.4738752,135.09489 C72.8290281,135.09489 62.4592217,123.290155 62.4592217,108.914901 C62.4592217,94.5396472 72.607595,82.7145587 85.4738752,82.7145587 C98.3405064,82.7145587 108.709962,94.5189427 108.488529,108.914901 C108.508531,123.290155 98.3405064,135.09489 85.4738752,135.09489 Z M170.525237,135.09489 C157.88039,135.09489 147.510584,123.290155 147.510584,108.914901 C147.510584,94.5396472 157.658606,82.7145587 170.525237,82.7145587 C183.391518,82.7145587 193.761324,94.5189427 193.539891,108.914901 C193.539891,123.290155 183.391518,135.09489 170.525237,135.09489 Z"
                                    ></path>
                                </svg>
                            </a>
                            {#if bugReportSession}
                                <button
                                    type="button"
                                    class="bug-report-button inline-flex items-center leading-none cursor-pointer text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                                    title={m.nav_report_bug()}
                                    onclick={() => (showBugReport = true)}
                                >
                                    <span class="sr-only">{m.nav_report_bug()}</span>
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 24 24"
                                        preserveAspectRatio="xMidYMid meet"
                                        class="h-5 w-5 block"
                                        fill="currentColor"
                                    >
                                        <path
                                            d="M12 4a4 4 0 0 1 3.995 3.8l.005 .2a1 1 0 0 1 .428 .096l3.033 -1.938a1 1 0 1 1 1.078 1.684l-3.015 1.931a7.17 7.17 0 0 1 .476 2.227h3a1 1 0 0 1 0 2h-3v1a6.01 6.01 0 0 1 -.195 1.525l2.708 1.616a1 1 0 1 1 -1.026 1.718l-2.514 -1.501a6.002 6.002 0 0 1 -3.973 2.56v-5.918a1 1 0 0 0 -2 0v5.917a6.002 6.002 0 0 1 -3.973 -2.56l-2.514 1.503a1 1 0 1 1 -1.026 -1.718l2.708 -1.616a6.01 6.01 0 0 1 -.195 -1.526v-1h-3a1 1 0 0 1 0 -2h3.001v-.055a7 7 0 0 1 .474 -2.173l-3.014 -1.93a1 1 0 1 1 1.078 -1.684l3.032 1.939l.024 -.012l.068 -.027l.019 -.005l.016 -.006l.032 -.008l.04 -.013l.034 -.007l.034 -.004l.045 -.008l.015 -.001l.015 -.002l.087 -.004a4 4 0 0 1 4 -4zm0 2a2 2 0 0 0 -2 2h4a2 2 0 0 0 -2 -2z"
                                        ></path>
                                    </svg>
                                </button>
                            {/if}
                            {#if followableGame}
                                <button
                                    type="button"
                                    class="follow-button inline-flex items-center leading-none cursor-pointer {following
                                        ? 'text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300'
                                        : 'text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'}"
                                    aria-pressed={following}
                                    title={following ? m.nav_following_game() : m.nav_follow_game()}
                                    onclick={toggleFollowing}
                                >
                                    <span class="sr-only">{m.nav_follow_game()}</span>
                                    {#if following}
                                        <BookmarkSolid class="h-5 w-5" aria-hidden="true" />
                                    {:else}
                                        <BookmarkOutline class="h-5 w-5" aria-hidden="true" />
                                    {/if}
                                </button>
                            {/if}
                        </div>
                    </div>
                    {#if sessionUser}
                        {#if sessionUser.status === UserStatus.Active}
                            <Button
                                size="xs"
                                color="blue"
                                class="{showPwaRefresh || canInstallPwa
                                    ? 'me-1'
                                    : 'me-4'} relative h-[30px]"
                                onclick={gotoDashboard}
                                ><span class="my-games-label">{m.nav_my_games()}</span><span
                                    class="games-label">{m.nav_games()}</span
                                >{#if showDashboardUnreadBadge}<span
                                        class="pointer-events-none absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white dark:ring-gray-800"
                                        aria-hidden="true"
                                    ></span><span class="sr-only">
                                        ({m.nav_unread_chat()})</span
                                    >{/if}</Button
                            >
                            {#if showPwaRefresh}
                                <button
                                    class="pwa-refresh me-1 cursor-pointer text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
                                    aria-label={m.nav_refresh_to_update()}
                                    onclick={() => location.reload()}
                                >
                                    <RefreshOutline class="h-6 w-6" aria-hidden="true" />
                                </button>
                            {/if}
                            {#if canInstallPwa}
                                <button
                                    class="pwa-install cursor-pointer text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
                                    aria-label={m.nav_install_app()}
                                    onclick={installPwa}
                                >
                                    <DownloadOutline class="h-6 w-6" aria-hidden="true" />
                                </button>
                            {/if}
                            <a
                                href="/tournaments"
                                class="competitions-link me-4 inline-flex items-center cursor-pointer text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
                                title={m.nav_tournaments_and_leagues()}
                            >
                                <span class="sr-only">{m.nav_tournaments_and_leagues()}</span>
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    class="h-6 w-6"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.8"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                >
                                    <path d="M8 21h8M12 17v4M7 4h10M17 4v8a5 5 0 0 1-10 0V4"></path>
                                    <path
                                        d="M7 6.5H5a2.5 2.5 0 0 0 0 5h2.4M17 6.5h2a2.5 2.5 0 0 1 0 5h-2.4"
                                    ></path>
                                </svg>
                            </a>
                        {/if}

                        <button
                            id="user-drop"
                            class="account-menu cursor-pointer text-gray-700 dark:text-gray-300"
                            aria-label={m.nav_open_account_menu()}
                        >
                            <span class="account-avatar"><AccountAvatar user={sessionUser} /></span>
                            <svg
                                class="game-menu-icon"
                                width="28"
                                height="28"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                aria-hidden="true"
                            >
                                <path d="M4 6h16M4 12h16M4 18h16"></path>
                            </svg>
                        </button>
                        <Dropdown
                            triggeredBy="#user-drop"
                            bind:isOpen={accountMenuOpen}
                            onclick={() => (accountMenuOpen = false)}
                        >
                            <DropdownGroup class="py-1">
                                <DropdownHeader class="py-2">
                                    <span class="block text-sm"
                                        >{sessionUser.username ||
                                            m.nav_username_not_assigned()}</span
                                    >
                                </DropdownHeader>
                                <DropdownDivider class={nextGame ? 'mb-0' : ''} />
                                {#if nextGame}
                                    <DropdownItem
                                        href={`/game/${nextGame.id}`}
                                        class="w-full bg-blue-50 text-left hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50"
                                    >
                                        <span
                                            class="inline-flex items-center gap-2 whitespace-nowrap"
                                        >
                                            {m.nav_next_turn()}
                                            <span
                                                class="inline-flex min-w-5 items-center justify-center rounded-full bg-blue-100 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                                                >{otherTurnCount}</span
                                            >
                                        </span>
                                    </DropdownItem>
                                    <DropdownDivider class="mt-0" />
                                {/if}
                                {#if callOffer}
                                    <DropdownItem
                                        class="w-full text-left whitespace-nowrap"
                                        onclick={() => (showCallGame = true)}
                                        >{callOffer.label}</DropdownItem
                                    >
                                    <DropdownDivider />
                                {/if}
                                {#if bgStatsUrl}
                                    <DropdownItem class="w-full text-left" href={bgStatsUrl}
                                        >{m.nav_log_to_bg_stats()}</DropdownItem
                                    >
                                {/if}
                                {#if bgStatsUrl}
                                    <DropdownDivider />
                                {/if}
                                <DropdownItem class="w-full text-left" onclick={gotoProfile}
                                    >{m.nav_profile()}</DropdownItem
                                >
                                <DropdownItem class="w-full text-left" onclick={openPreferences}
                                    >{m.preferences_title()}</DropdownItem
                                >
                                <DropdownItem class="w-full text-left" onclick={gotoNotifications}
                                    >{m.nav_notifications()}</DropdownItem
                                >
                                {#if authorizationService.isAdmin}
                                    <DropdownItem class="w-full text-left" onclick={gotoAdmin}
                                        >Admin</DropdownItem
                                    >
                                {/if}
                                <DropdownDivider />
                                <DropdownItem
                                    onclick={gotoAbout}
                                    class="{aboutMenuClass} w-full text-left"
                                    >{m.nav_about_us()}</DropdownItem
                                >
                                {#if reportGame}
                                    <DropdownItem
                                        class="w-full text-left"
                                        onclick={() => contentReport.open()}
                                        >{m.nav_report()}</DropdownItem
                                    >
                                {/if}
                                <DropdownItem
                                    onclick={gotoPayItForward}
                                    class="md:hidden w-full text-left whitespace-nowrap dark:text-[#f2dfae]"
                                    >{m.nav_pay_it_forward()}</DropdownItem
                                >

                                <DropdownDivider class={aboutMenuClass} />
                                {#if authorizationService.canUseDeveloperTools}
                                    <li>
                                        <Toggle
                                            bind:checked={authorizationService.debugViewEnabled}
                                            class="rounded p-2 hover:bg-gray-100 dark:hover:bg-gray-600"
                                            >Debug</Toggle
                                        >
                                    </li>
                                {/if}
                                {#if authorizationService.isAdmin}
                                    <li>
                                        <Toggle
                                            checked={authorizationService.adminCapabilitiesEnabled}
                                            onchange={setAdminCapabilities}
                                            class="rounded p-2 hover:bg-gray-100 dark:hover:bg-gray-600"
                                            >Admin</Toggle
                                        >
                                    </li>
                                {/if}
                                <DropdownItem class="w-full text-left" onclick={logout}
                                    >{m.nav_sign_out()}</DropdownItem
                                >
                                {#if authorizationService.canUseDeveloperTools}
                                    <DropdownDivider />
                                    <DropdownItem
                                        class="w-full text-left dark:text-gray-400 font-mono text-xs py-1"
                                        >FE: v{manifestService.getFrontendVersion()}</DropdownItem
                                    >
                                    {#if gameLogicVersion}
                                        <DropdownItem
                                            class="w-full text-left dark:text-gray-400 font-mono text-xs py-1"
                                            >Logic: v{gameLogicVersion ?? 'N/A'}</DropdownItem
                                        >
                                    {/if}
                                    {#if gameUiVersion}
                                        <DropdownItem
                                            class="w-full text-left dark:text-gray-400 font-mono text-xs py-1"
                                            >UI: v{gameUiVersion ?? 'N/A'}</DropdownItem
                                        >
                                    {/if}
                                    {#if seed !== undefined}
                                        <DropdownItem class="w-full text-left py-1"
                                            >{@render gameSeed()}</DropdownItem
                                        >
                                    {/if}
                                {/if}
                            </DropdownGroup>
                        </Dropdown>
                    {:else}
                        {#if canInstallPwa}
                            <button
                                class="pwa-install me-1 cursor-pointer text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
                                aria-label={m.nav_install_app()}
                                onclick={installPwa}
                            >
                                <DownloadOutline class="h-6 w-6" aria-hidden="true" />
                            </button>
                        {/if}
                        <LanguageMenu />
                        <Button onclick={() => openLoginModal()} size="sm" color="blue"
                            >{m.nav_sign_in()}</Button
                        >
                    {/if}
                </div>
            </div>
            <div
                class="mobile-game-title flex justify-center sm:hidden w-full overflow-hidden text-ellipsis"
            >
                {@render gameName()}
            </div>
        </div>
    </Navbar>
    <!-- Inside the measured header so tables sized below it still fit the window. -->
    {#if notificationService.shouldShowPrompt()}
        <Banner id="default-banner" class="relative" type="top" dismissable={false}>
            <div class="flex items-center justify-between w-full">
                <div class="flex items-center">
                    <p
                        class="flex items-center text-sm font-normal text-gray-500 dark:text-gray-400"
                    >
                        <span
                            class="inline-flex p-1 me-3 bg-gray-200 rounded-full dark:bg-gray-600"
                        >
                            <BellSolid class="w-3 h-3 text-gray-500 dark:text-gray-400" />
                            <span class="sr-only">{m.notification_prompt_icon()}</span>
                        </span>
                        <span>{m.notification_prompt_question()}</span>
                    </p>
                    <Button
                        onclick={() => requestNotificationPermission()}
                        color="blue"
                        class="ms-4 max-h-[24px]"
                        size="xs">{m.notification_prompt_allow()}</Button
                    >
                </div>

                <div class="flex">
                    <Button
                        onclick={() => dismissPrompt()}
                        color="light"
                        class="ms-4 max-h-[24px]"
                        size="xs">{m.close()}</Button
                    >
                </div>
            </div></Banner
        >
    {/if}
</div>
{#if sessionUser}
    {#if reauthentication.pending}
        {#key reauthentication.pending}
            <ReauthenticationPrompt action={reauthentication.pending} />
        {/key}
    {/if}
{:else}
    <AuthModal
        bind:open={showLoginModal}
        title={loginViewTitles[loginView]()}
        label={loginView === 'signin' ? m.nav_sign_in() : loginViewTitles[loginView]()}
        variant={loginView === 'signin' ? 'welcome' : 'form'}
    >
        <LoginPanel bind:view={loginView} />
    </AuthModal>
{/if}
{#if bugReportSession}
    <BugReportModal bind:open={showBugReport} session={bugReportSession} />
{/if}
{#if reportGame}
    <ReportContentModal game={reportGame} messages={chatService.currentGameChat?.messages ?? []} />
{/if}
{#if callOffer && gameService.currentGameSession}
    <CallGameModal
        bind:open={showCallGame}
        session={gameService.currentGameSession}
        concession={callOffer.concession}
    />
{/if}
{#if sessionUser}
    <Modal
        bind:open={showPreferences}
        title={m.preferences_title()}
        size="sm"
        outsideclose
        autoclose={false}
    >
        <PreferencesPanel />
    </Modal>
{/if}
<Modal
    bind:open={showCreateGameModel}
    size="xs"
    autoclose={false}
    class="w-full"
    outsideclose
    dismissable={false}
    onclick={(e) => e.stopPropagation()}
>
    <GameEditForm oncancel={() => closeCreateModal()} onsave={(game) => onGameCreate()} />
</Modal>
<Modal
    bind:open={showCancelPrompt}
    size="xs"
    autoclose={false}
    class="w-full"
    outsideclose
    dismissable={false}
    onclick={(e) => e.stopPropagation()}
>
    <Alert color="blue" class="dark:bg-transparent dark:text-blue-400">
        <div class="flex items-center gap-3">
            <span class="text-lg font-medium">{m.notification_prompt_dismissed_title()}</span>
        </div>
        <p class="mt-2 mb-4 text-sm">
            {m.notification_prompt_dismissed_body()}
        </p>
        <div class="flex gap-2">
            <Button
                onclick={() => {
                    showCancelPrompt = false
                }}
                size="xs"
                color="blue">{m.got_it()}</Button
            >
            <Button onclick={openPreferences} size="xs" outline color="light"
                >{m.notification_prompt_go_to_preferences()}</Button
            >
        </div>
    </Alert>
</Modal>
<TurnFavicon />
{@render children()}

<style>
    .game-logo,
    .game-menu-icon,
    .games-label {
        display: none;
    }
    .my-games-label {
        white-space: nowrap;
    }
    .account-menu {
        display: grid;
        place-items: center;
        border-radius: 4px;
    }
    .account-menu:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 3px;
    }
    .pwa-refresh,
    .pwa-install {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border-radius: 4px;
    }
    .pwa-refresh:focus-visible,
    .pwa-install:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
    }
    /* In a game the board gets the height. */
    .game-session-header :global(.site-navbar) {
        padding-block: 6px;
    }
    .game-session-header .header-title {
        padding-block: 0;
    }
    .game-session-header .header-title :global(h4) {
        font-size: 20px;
        line-height: 28px;
    }
    @media (width >= 640px) {
        .game-session-header .pwa-refresh,
        .game-session-header .pwa-install {
            width: 36px;
            height: 36px;
        }
    }
    .game-session-header .about-link {
        display: none;
    }
    .game-session-header .pay-it-forward-label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    @media (width < 640px) {
        .mobile-game-header :global(.site-navbar) {
            padding-block: 4px;
        }
        .mobile-game-header .header-brand {
            padding-left: 8px;
        }
        .mobile-game-header .header-actions {
            margin-left: 8px;
        }
        .mobile-game-header .header-title {
            display: block;
            flex: 1;
            margin-left: 12px;
            padding: 0;
        }
        .mobile-game-header .header-title :global(h4) {
            margin: 0;
            max-width: none;
            font-size: 14px;
            line-height: 20px;
            text-align: left;
        }
        .mobile-game-header .games-label {
            display: inline;
        }
        .mobile-game-header .mobile-game-title,
        .mobile-game-header .my-games-label,
        .mobile-game-header .full-logo,
        .mobile-game-header .account-avatar {
            display: none;
        }
        .game-session-header .header-links {
            margin-right: 4px;
        }
        .game-session-header .community-link,
        .game-session-header .competitions-link {
            display: none;
        }
        .game-session-header .header-icons {
            gap: 0;
        }
        .mobile-game-header .bug-report-button,
        .mobile-game-header .follow-button,
        .mobile-game-header .pay-it-forward-icon {
            justify-content: center;
            width: 40px;
            height: 40px;
        }
        .mobile-game-header .pay-it-forward-icon {
            width: 32px;
        }
        .mobile-game-header .game-logo {
            display: block;
            width: 28px;
            height: 28px;
        }
        .mobile-game-header .game-menu-icon {
            display: block;
        }
        .mobile-game-header .account-menu {
            width: 40px;
            height: 40px;
        }
    }
</style>
