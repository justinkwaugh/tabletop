import { Empire, Mode } from '@tabletop/pax-pamir'

export enum NewsColumn {
    Colonial = 'colonial',
    Afghan = 'afghan',
    Struggle = 'struggle'
}

export type NewsStory = { lead?: string; body: string }

export const MASTHEADS: Record<Mode, string> = {
    [Mode.Military]: 'Anarchy in Asia!',
    [Mode.Intelligence]: 'Espionage in Asia!',
    [Mode.Political]: 'Intrigue in Asia!',
    [Mode.Economic]: 'Prosperity in Asia!'
}

export const COLUMN_HEADS: Record<NewsColumn, string> = {
    [NewsColumn.Colonial]: 'Colonial power supreme!',
    [NewsColumn.Afghan]: 'Afghan state reemerges!',
    [NewsColumn.Struggle]: 'Struggle in Central Asia continues'
}

export function newsColumn(empire: Empire | undefined): NewsColumn {
    if (empire === undefined) return NewsColumn.Struggle
    return empire === Empire.Afghan ? NewsColumn.Afghan : NewsColumn.Colonial
}

// Cole Wehrle's text from the backs of the Regime cards, what a Topple brings under each regime.
export const NEWS: Record<Mode, Record<NewsColumn, NewsStory>> = {
    [Mode.Military]: {
        [NewsColumn.Colonial]: {
            body: 'After a colonial hot war, a heavily militarized and autocratic buffer state emerges. In order to offset expenses, state investment attempts to purchase and develop many natural resources.'
        },
        [NewsColumn.Afghan]: {
            lead: 'Eyes expansion in crumbling Sikh state?',
            body: 'Afghan forces fend off colonial incursions. Can such a state make the transition to a functioning civic government or will it fragment?'
        },
        [NewsColumn.Struggle]: {
            body: 'War abroad fails to produce any results, miring participants further in the region’s affairs and exhausting the native population. Accusations of imperial overreach damage the government’s reputation in both London and Saint Petersburg.'
        }
    },
    [Mode.Intelligence]: {
        [NewsColumn.Colonial]: {
            lead: 'Another crown jewel for the empire?',
            body: 'Intelligence networks triumph, allowing for the management of a vast colonial state with relatively few colonial administrators.'
        },
        [NewsColumn.Afghan]: {
            body: 'Intelligence resources allow a single political faction to gain the upper hand over their rivals and elude any direct colonial incursion. This produces an autonomous state which nonetheless continues to receive overtures from both Britain and Russia.'
        },
        [NewsColumn.Struggle]: {
            body: 'Xenophobia increases as foreign agents are expelled from the region. Even traditional lines of political and diplomatic communication within the region are subject to scrutiny and a period of fragmented isolation begins.'
        }
    },
    [Mode.Political]: {
        [NewsColumn.Colonial]: {
            body: 'The empire successfully cobbles together a coalition of local rulers in order to build a colonial proxy state. Increased investment from the empire follows as the local rulers are personally enriched at the expense of their populations.'
        },
        [NewsColumn.Afghan]: {
            lead: 'Popular uprising imminent?',
            body: 'A loose confederacy of despots fosters a sense of autocratic stability. The economy remains depressed as the ruling classes extract the region’s wealth and consolidate control.'
        },
        [NewsColumn.Struggle]: {
            body: 'The failure of regional rulers to bring stability results in a mass uprising. Rural tribal leaders orchestrate massive purges of the ruling class.'
        }
    },
    [Mode.Economic]: {
        [NewsColumn.Colonial]: {
            lead: 'European investors eye lucrative gains.',
            body: 'A prosperous colonial republic emerges. Investment firms in Europe are able to capitalize on the vast mineral resources of Afghanistan and its markets begin to respond to global forces.'
        },
        [NewsColumn.Afghan]: {
            body: 'A free and independent republic emerges. Stability brings regional investment and the development of autonomous and stable local industry.'
        },
        [NewsColumn.Struggle]: {
            body: 'Damaging trade policies and highly leveraged banks cause the regional economy to collapse, perpetuating violence and increasing the power of regional despots.'
        }
    }
}
