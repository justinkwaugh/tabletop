import { Game, Player, type BugReportRequest, type BugReportView } from '@tabletop/common'
import { Type } from 'typebox'
import {
    ButtonStyle,
    ComponentType,
    type APIEmbedField,
    type RESTPostAPIChannelMessageJSONBody,
    type RESTPostAPIGuildForumThreadsJSONBody
} from 'discord-api-types/v10'
import { truncate } from './discordFormatting.js'
import { siteUrl } from '../site/siteUrl.js'
import { SITE_NAME } from '../site/siteName.js'

export type BugReporter = {
    username: string
    discordUserId?: string
}

export type ScenarioAttachment =
    { attached: true; filename: string } | { attached: false; bytes: number }

export type ReportedGame = Type.Static<typeof ReportedGame>
export const ReportedGame = Type.Object({
    ...Type.Pick(Game, ['id', 'typeId', 'name', 'status', 'activePlayerIds']).properties,
    players: Type.Array(Type.Pick(Player, ['id', 'name']))
})

export type BugReportPostContext = {
    reportId: string
    titleName: string
    reporter: BugReporter
    appliedTagIds: string[]
    reportedAt: Date
    attachedFilenames: string[]
    screenshotsLeftOut: number
}

export type BugReportDataContext = {
    reportId: string
    frontendHost: string
    titleName: string
    reporterUserId: string
    liveActionCount: number | undefined
    storedLocally: boolean
    reportedAt: Date
    scenario?: ScenarioAttachment
    exploration?: ReportedExploration
    attachedFilenames: string[]
}

export type ReportedExploration = {
    actionCount: number
    scenario: ScenarioAttachment
}

const BUG_COLOR = 0xef4444
const NOT_STARTED = 'Not started'
const EXPLORATION_MISSING =
    "Not sent: too large, or the reporter's page was loaded before reports carried explorations"

// Discord rejects the whole request when any of these fields is over its limit.
const Limit = {
    ThreadName: 100,
    EmbedTitle: 256,
    FieldValue: 1024
} as const

export function reportIdLine(reportId: string): string {
    return `report ${reportId}`
}

export function dataMessageContent(reportId: string, threadUrl?: string): string {
    const opening = `Data for bug ${reportIdLine(reportId)}`
    return threadUrl ? `${opening} · ${threadUrl}` : opening
}

// The public forum post: only what the reporter chose to say, and nothing that opens the game or
// reveals other players. The rest goes to the staff-only data message.
export function bugReportPost(
    game: ReportedGame,
    report: BugReportRequest,
    context: BugReportPostContext
): RESTPostAPIGuildForumThreadsJSONBody {
    return {
        name: truncate(`${context.titleName}: ${firstLine(report.description)}`, Limit.ThreadName),
        applied_tags: context.appliedTagIds,
        message: {
            embeds: [
                {
                    title: truncate(context.titleName, Limit.EmbedTitle),
                    description: report.description,
                    color: BUG_COLOR,
                    fields: [
                        { name: 'Reporter', value: reporterLabel(context.reporter), inline: true },
                        { name: 'Status', value: game.status, inline: true },
                        { name: 'Viewing', value: publicViewLabel(report.view), inline: true },
                        { name: 'Versions', value: versionsLabel(report) },
                        ...screenshotFields(context.screenshotsLeftOut)
                    ],
                    footer: { text: `${SITE_NAME} · ${reportIdLine(context.reportId)}` },
                    timestamp: context.reportedAt.toISOString()
                }
            ],
            attachments: uploadedFiles(context.attachedFilenames),
            allowed_mentions: { parse: [] }
        }
    }
}

export function bugReportDataMessage(
    game: ReportedGame,
    report: BugReportRequest,
    context: BugReportDataContext
): RESTPostAPIChannelMessageJSONBody {
    const gameUrl = context.storedLocally
        ? undefined
        : siteUrl(`/game/${game.id}`, context.frontendHost)
    const { liveActionCount, scenario, exploration } = context
    return {
        content: dataMessageContent(context.reportId),
        embeds: [
            {
                title: truncate(game.name, Limit.EmbedTitle),
                url: gameUrl,
                color: BUG_COLOR,
                fields: [
                    { name: 'Game', value: context.titleName, inline: true },
                    { name: 'Reporter ID', value: context.reporterUserId, inline: true },
                    {
                        name: 'Actions',
                        value: liveActionCount?.toString() ?? NOT_STARTED,
                        inline: true
                    },
                    {
                        name: 'Viewing',
                        value: viewLabel(
                            report.view,
                            report.view.exploring ? exploration?.actionCount : liveActionCount
                        ),
                        inline: true
                    },
                    { name: 'Active players', value: activePlayerNames(game) },
                    clientField(report),
                    ...scenarioFields('Scenario', scenario),
                    ...(report.view.exploring && !exploration
                        ? [{ name: 'Exploration', value: EXPLORATION_MISSING }]
                        : scenarioFields('Exploration', exploration?.scenario)),
                    context.storedLocally
                        ? {
                              name: 'Hotseat',
                              value: "Kept only in the reporter's browser, so the scenario is the only copy"
                          }
                        : {
                              name: 'Investigate',
                              value: `\`node tools/investigate/src/cli.mjs game ${game.id}\``
                          }
                ],
                timestamp: context.reportedAt.toISOString()
            }
        ],
        components: gameUrl
            ? [
                  {
                      type: ComponentType.ActionRow,
                      components: [
                          {
                              type: ComponentType.Button,
                              style: ButtonStyle.Link,
                              label: 'Open game',
                              url: gameUrl
                          }
                      ]
                  }
              ]
            : undefined,
        attachments: uploadedFiles(context.attachedFilenames),
        allowed_mentions: { parse: [] }
    }
}

// Discord matches each entry to the uploaded file at the same position.
function uploadedFiles(filenames: readonly string[]) {
    return filenames.length > 0 ? filenames.map((filename, id) => ({ id, filename })) : undefined
}

function clientField(report: BugReportRequest): APIEmbedField {
    return {
        name: 'Client',
        value: truncate(
            [
                report.client.userAgent,
                `${report.client.viewport}${report.client.installedApp ? ' · installed app' : ''}`
            ].join('\n'),
            Limit.FieldValue
        )
    }
}

function scenarioFields(name: string, scenario: ScenarioAttachment | undefined): APIEmbedField[] {
    if (!scenario) {
        return []
    }
    const value = scenario.attached
        ? `Open \`${scenario.filename}\` with **Load from file…** in the title's dev harness; it is a real game, so keep it out of the repository`
        : `Too large to attach (${(scenario.bytes / 1_000_000).toFixed(1)} MB)`
    return [{ name, value }]
}

function screenshotFields(leftOut: number): APIEmbedField[] {
    return leftOut > 0
        ? [{ name: 'Screenshots', value: `${leftOut} left out, over the upload limit` }]
        : []
}

function reporterLabel(reporter: BugReporter): string {
    return reporter.discordUserId
        ? `${reporter.username} (<@${reporter.discordUserId}>)`
        : reporter.username
}

function publicViewLabel(view: BugReportView): string {
    if (view.exploring) return 'Exploration'
    return view.inHistory ? 'History' : 'Live'
}

function viewLabel(view: BugReportView, latestActionCount: number | undefined): string {
    const position = `after ${view.actionCount ?? '?'} of ${latestActionCount ?? '?'} actions`
    if (view.exploring) {
        return `Exploration, ${position}`
    }
    return view.inHistory ? `History, ${position}` : 'Live'
}

function activePlayerNames(game: ReportedGame): string {
    const activeIds = game.activePlayerIds ?? []
    const names = game.players
        .filter((player) => activeIds.includes(player.id))
        .map((player) => player.name)
    return names.length > 0 ? names.join(', ') : 'None'
}

function versionsLabel(report: BugReportRequest): string {
    const { logic, ui, site } = report.versions
    return `Logic ${logic ?? '?'} · UI ${ui ?? '?'} · Site ${site ?? '?'}`
}

function firstLine(text: string): string {
    return text.trim().split('\n', 1)[0]
}
