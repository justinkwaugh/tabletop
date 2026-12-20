<script lang="ts">
    import { onMount } from 'svelte'
    import type { GameCatalogEntry } from '@tabletop/common'
    import GameTitlePage from '$lib/components/GameTitlePage.svelte'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { getLoginModal } from '$lib/stores/loginModal'
    import { clearLoginContinuation, saveLoginContinuation } from '$lib/utils/loginContinuation'
    import { titleUrl } from '$lib/utils/libraryTitles'
    import { m } from '$lib/paraglide/messages'

    let { title }: { title: GameCatalogEntry } = $props()
    const { authorizationService } = getAppContext()
    const openLoginModal = getLoginModal()

    function forgetReturnPathOfVisitor() {
        // A new account still needs its way back here after onboarding.
        if (!authorizationService.getSessionUser()) clearLoginContinuation()
    }

    onMount(() => {
        saveLoginContinuation(titleUrl(title))
        return forgetReturnPathOfVisitor
    })
</script>

<GameTitlePage
    {title}
    actionLabel={m.library_title_sign_up_to_play()}
    onaction={() => openLoginModal('signup')}
/>
