# Player Emails from Administrators and Stalls

Two emails reach a player outside the turn reminders, which never use email:

- **Administrator message.** From an account on the admin Users tab, an Administrator writes a message and may choose one of the player's games in play, which adds a link to it. `AdministratorMessages` (`libs/backend-services/src/moderation/administratorMessages.ts`) sends it straight away from the `backend` service. It reaches players who turned off game emails, since it is a one-to-one service message, and refuses accounts that are banned, deleted or have no address.
- **Stalled turn.** When a Tournament or League Game goes 2 days without a move, `TournamentStallAlerts` queues `/tasks/email/sendTurnStalledEmail` on the `game-end-email` queue for each player it waits on, once per stall, unless they turned off game emails. The `tasks` service sends it. The Administrators' Discord DM for the same stall links each waiting player's Users tab entry.

## Replies

Both emails come from `noreply@`. With `PLAYER_REPLY_TO_EMAIL` set they carry that address as Reply-To and invite a reply; without it they don't, and the stalled-turn email tells the player to let an administrator know instead. Each service reads its own setting, so set it on both. Releases keep it.

```sh
for service in backend tasks; do
  gcloud run services update "$service" \
    --project tabletop-426201 \
    --region us-central1 \
    --update-env-vars PLAYER_REPLY_TO_EMAIL=<reply address>
done
```

## Rollout

1. Release the backend. Stalled-turn emails start with the next stall.
2. Release the Site Frontend for the **Email a message** form on the Users tab.
3. Set `PLAYER_REPLY_TO_EMAIL` (above) whenever the reply mailbox is ready.

## Records

- `Administrator emailed an account`: the Administrator, the account and the game, never the message.
