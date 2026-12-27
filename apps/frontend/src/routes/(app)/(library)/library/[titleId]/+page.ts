import { error } from '@sveltejs/kit'
import { AuthorizationCategory } from '@tabletop/frontend-components'
import { getAppContext } from '$lib/stores/appContext.svelte'
import { m } from '$lib/paraglide/messages'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, url }) => {
    const { authorizationService, catalogService } = getAppContext()
    await authorizationService.initialize()

    if (!authorizationService.getSessionUser()) {
        await catalogService.whenReady()
        const entry = catalogService.getEntries().find((title) => title.id === params.titleId)
        if (entry) return { view: 'visitor' as const, entry }
    }

    await authorizationService.authorizeRoute({
        category: AuthorizationCategory.ActiveUser,
        intendedUrl: url
    })
    await catalogService.whenReady()
    const user = authorizationService.getSessionUser()
    const entry =
        user && catalogService.getEntries(user).find((title) => title.id === params.titleId)
    if (!entry) error(404, m.library_title_unavailable())
    return { view: 'player' as const, entry }
}
