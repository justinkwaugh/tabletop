# Game automatic start

Every remote game starts automatically one minute after it becomes Ready. The Owner may start it sooner.

A game whose only seat is the Owner's has nobody to wait for: `GameService` starts it in the request that creates or forks it, or in the edit that leaves the Owner alone. If that start fails after the game is stored, the Owner can start it from its card, and after an edit the countdown described below starts it too.

When the final seat of a game is Joined, the game-update transaction that makes it Ready also records `autoStartAt` one minute later. The backend then enqueues an internal `/tasks/games/autoStart` request carrying the game ID and that timestamp. The same transaction logic clears `autoStartAt` when a Player leaves or declines, or when the game starts. Only a change into Ready schedules a countdown, so an invite-only game that was already Ready before every game started automatically waits for its Owner until it next becomes Ready. A queued task is never deleted. Its timestamp acts as the countdown's identity, so a task from a cancelled or restarted countdown does nothing.

Enqueue failures propagate to the joining Player or updating Owner. The committed countdown remains, and retrying the join or update enqueues its task again. Duplicate tasks share the countdown's identity, so at most one starts the game.

The task starts the game only if the stored `autoStartAt` still matches, checked inside the start transaction. The initial Game State is built from the game read before that transaction, so the start also fails if the game changed since that read, for example through an Owner's configuration edit. The queue then retries with a fresh read. A task for a game the Owner already started returns successfully. Once the start commits, a failure to notify Players is logged rather than failing the task, because a retry would find the game started and could not resend them.

Game cards show `Starting in Ns`, then `Starting…`. The client clock only renders text.

## Deployment

Create the `game-auto-start` Cloud Tasks queue in `us-central1` before deploying a backend that enqueues it:

```sh
gcloud tasks queues create game-auto-start --location=us-central1 \
  --max-concurrent-dispatches=10 --max-dispatches-per-second=5 \
  --min-backoff=10s --max-backoff=300s
```
