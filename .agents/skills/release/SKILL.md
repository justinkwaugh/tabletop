---
name: release
description: Release and deploy a game, the site frontend, the backend, or the realtime relay to production with tools/deploy. Use when asked to release, deploy, publish, or ship any of them, or to check what is currently serving.
---

# Release

Publishing is one command, `release-game` for a game, `release-frontend` for the site frontend,
`release-backend` for the Cloud Run backend, or `release-realtime` for the realtime relay on its
VM. Each bumps versions, commits, tags, pushes, and
deploys. The work of this skill is
choosing the flags correctly and confirming them with the user. Run every command from the
repository root as `node tools/deploy/esm/cli.js <command>`; build the tool first with
`pnpm --filter @tabletop/deploy run build` if `esm/` is missing.

The frontend differs from a game in two ways: it has no `--logic` flag, since it is a single
artifact, and it needs its own release to ship shared Game Client changes to players even when
no game changed (`docs/adr/0004-game-ui-host-bridge-contract.md`). Its build also needs the
deployment's gitignored `apps/frontend/.env.production` and `apps/frontend/legal/` (privacy
policy and terms, `docs/legal/README.md`); from a checkout that lacks them, such as a T3
worktree, symlink both from the main checkout. The release prints which legal documents it found;
report that line to the user.

The backend is a container image built by Cloud Build and deployed to the `tasks` and
`backend` Cloud Run services together, always tasks first because backend hands work to it,
serving traffic immediately. `--no-traffic` stages a
revision instead and `promote-backend` later shifts traffic to it; `--service=backend|tasks`
narrows either; `rollback-backend <revision>` reverts. A backend deploy takes several minutes because the image builds remotely.

The realtime relay is a Go binary on the `realtime` VM, deployed over IAP. Its preflight is
`preflight --realtime`, and `rollback-realtime` swaps the previous binary back in. Go must be on
`PATH` (`/usr/local/go/bin` in the devcontainer). A deploy restarts the relay, which closes every
stream; clients reconnect within seconds and resync, so say so when suggesting one.

## 1. Preflight

Run `preflight --game=<gameId>`, `preflight --frontend`, or `preflight --backend` and report
to the user, before anything else:

- the serving logic and UI versions, or that the serving manifest is unavailable and why;
- the local versions and whether they match serving;
- which artifacts changed since their release baseline, with the file list and commits.

For a game the preflight is deterministic about `--logic`: `release needed: logic and ui` means
pass `--logic`; `release needed: ui` means omit it. It counts the game's own package and its
family libraries (for an 18xx title, `libs/18xx` is part of the game's logic) and leaves out the
platform packages every game shares. Platform changes since the baseline are still listed under
`platform changes`; report them to the user, because a platform fix the game needs is a reason
to pass `--logic` even when the count says otherwise. That override is the user's call.

When the platform changes touch `libs/frontend-components`, run `pnpm check` in the game's UI
package before releasing, and stop on an error. The release's own build and bundle do not type
check the UI, so a shared session member that clashes with one of the title's
(`docs/agent-coding-policy.md`, rule 43) would ship.

For the frontend there is no exclusion: it bundles the platform packages, so a change to
`libs/frontend-components` or `libs/common` is a frontend change and `release needed: frontend`
means release it.

Stop and tell the user when:

- `release needed: none` — nothing to publish; ask what they expected to ship.
- `working tree clean: no` — release refuses a dirty tree. Show `git status --short` and ask
  whether to commit the changes, since committing is the user's decision.
- the branch is not the one the user intends to release from.

## 2. Choose the bump

The bump is the user's decision. If they gave `--major`, `--minor`, or `--patch`, use it. If
they did not, suggest one from the preflight's changed files and commits, show the evidence,
and get explicit confirmation or a different choice with `AskUserQuestion` before continuing.

For logic, the bump has runtime meaning: a loaded client on an older logic version keeps
playing against a newer minor or patch, and must reload on a new major
(`docs/contexts/game-distribution/CONTEXT.md`, Loaded Client Compatibility). Suggest:

- **major**: State or Action schema changes, changed action semantics, removed or renamed
  actions, anything a loaded client could not continue through.
- **minor**: new actions, options, or rules kept compatible with existing games.
- **patch**: fixes with no schema or interface change.

For a UI-only release: **major** for a change to the game's visual contract or the host bridge
usage, **minor** for new interactions or screens, **patch** for fixes and styling.

For the frontend: **major** for a host bridge contract change that older UI Artifacts cannot
tolerate, **minor** for new site features, **patch** for fixes and styling.

For the backend: **major** for an API or persistence change that a deployed frontend or stored
game cannot survive, **minor** for new endpoints or behaviour, **patch** for fixes. The backend
loads game logic from the bucket, so a game logic change never needs a backend release.

For the realtime relay: **major** for a change to the stream protocol or token contract that a
deployed frontend or backend cannot survive, **minor** for new events or behaviour, **patch** for
fixes.

A hosted game exists for The Old Prince, so a logic major there means an already-running game
must survive the schema change. Say so in the suggestion when it applies.

## 3. Release

Run `release-game --game=<gameId> [--logic] --<bump>`, `release-frontend --<bump>`, or
`release-backend --<bump>` and wait for it to finish. Before it uploads anything it prints two lines, `serving before deploy:` and `deploying:`; relay both to
the user verbatim, as the record of what production had and what is about to replace it. It then
prints each step with its log path. On failure, read the log it names under `/tmp`, report the
failing step and the error text, and then:

- if the failure came before `Pushed`, nothing was published and nothing was tagged remotely;
  fix the cause and rerun the same command;
- if the failure came after `Pushed`, the release exists. Rerun the deploy only, with
  `deploy-game --game=<gameId> [--logic]` using the same `--logic` choice, `deploy-frontend`,
  or `deploy-backend`. A second release command would spend another version. If commits have landed since the release, the
  tag is no longer on HEAD: check out the tag (`git checkout <tag>`), run `deploy-game` there,
  and return to the branch afterwards.
- A deploy that failed after uploading an artifact is safe to rerun: the tool reuses an
  existing artifact for the tagged version and continues with the remaining steps.
- A frontend failure that prints a `hosting:` or `the manifest names` line came after the
  site files started switching on Firebase Hosting; the line says which version Hosting and the
  manifest name. Relay it, then rerun the deploy or run `sync-hosting` as it says, and confirm
  `preflight --frontend` reports that Hosting serves the manifest's version. A frontend failure
  without such a line changed nothing.
- `Frontend releases need backend …` or `needs hosting.channel` means the frontend cannot be
  released yet: release the backend first, or use the deploy config that sets `hosting.channel`.
- `spawn gcloud ENOENT` or `No credentialed accounts` means this environment cannot upload.
  The Cloud CLI must be installed and logged in (`gcloud auth login --no-launch-browser`);
  that login is interactive, so hand it to the user.

## 4. Report

The command ends with `deploy SUCCEEDED:` or `deploy FAILED:` followed by `serving now:`, the
logic and UI versions the backend reports after the run. Relay those two lines verbatim, then
add the tags created and the pushed commit. The tool itself fails when the backend still
reports the old versions after the manifest upload, so a `SUCCEEDED` line already means
production serves the new versions. For the backend it also fails unless each service's Cloud Run
traffic is 100% on the new revision; the version it reports comes from the `latest---` URL, which
reaches the newest revision whatever the traffic split, so it cannot show this on its own. Report the outcome in exactly this shape:

```
Result: success | failure (<failing step>)
Served before: logic <x> / ui <y>
Deployed:      <artifacts and versions>
Serving now:   logic <x> / ui <y>
```

## Rolling back or switching

`list --game=<id>` or `list --frontend` prints the publication history with the current one
marked. `rollback` selects the previous publication; `switch --game=<id> --ui-version=<v>
[--logic-version=<v>]` or `switch --frontend --version=<v>` selects specific ones. These only
rewrite the manifest, verify the artifacts exist first, and print the same before, deploying,
SUCCEEDED or FAILED, and serving lines as a deploy; report them in the same shape. A selection
that changes logic is a Logic Rollback: relay the caution the tool prints and get explicit
confirmation before running it, since games whose state was written by the newer logic may not
load. The backend rolls back by Cloud Run revision with `rollback-backend <revision>`.

## Pruning old versions

`prune (--game=<id> | --frontend | --all)` deletes artifact versions the manifest no longer
references, keeping the current selection, the rollback history, and versions replaced in the
last 7 days. It prints the plan only; deleting needs `--apply`, so show the user the dry run and get
confirmation first. After pruning, `switch` can no longer select the deleted versions.

Game and frontend deploys prune their own target automatically after success and print
`prune SUCCEEDED: deleted ...`; mention the count in the report. A `prune FAILED` line leaves
the deploy's result unchanged: report it separately.

## Boundaries

The release commands are the only paths that change package versions. A shared Game Client
change reaches an already-published game only when that game's UI is republished, so after a
frontend release check which games' UI Artifacts must follow
(`docs/adr/0004-game-ui-host-bridge-contract.md`).
