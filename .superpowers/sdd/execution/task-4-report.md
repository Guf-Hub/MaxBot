# Task 4 — Runtime cleanup, examples, and documentation alignment

## Status

Completed locally. Deployment smoke and release remain pending by design.

## RED → GREEN evidence

Before the runtime rename, the VM loader was changed to the required order `errors.js`, `utils.js`, `helpers.js`, `bot.js`, and the regression test `VM loader загружает v2 helpers до client runtime` was added. Running:

```text
npm test -- --test-name-pattern='VM loader загружает v2 helpers до client runtime'
```

failed with `ENOENT` for `bot/helpers.js` (64 loader-dependent tests failed for that same missing runtime file). After renaming `bot/builders.js` to `bot/helpers.js`, focused verification passed:

```text
node --test test/helpers.test.js
```

Result: 4 passed, 0 failed, including the new VM-loader regression.

## Runtime and removed files

- Retained runtime: `bot/errors.js`, `bot/utils.js`, `bot/helpers.js`, `bot/bot.js` and `bot/appsscript.json`.
- Renamed `bot/builders.js` to `bot/helpers.js`; the VM loader uses the required order.
- Deleted stale `bot/types.js`.
- Deleted v1 examples: `examples/bot.js`, `examples/command.js`, `examples/error-handling.js`, `examples/inheritance.js`.
- Replaced legacy keyboard/media examples and added the exact v2 set: `examples/webhook.js`, `examples/keyboard.js`, `examples/media.js`.
- Deleted duplicate v1 documentation: `src/metods.md`, `src/structure.md`.

## Documentation and manifest facts

- `bot/appsscript.json` retains V8, `Europe/Moscow`, Stackdriver exception logging, and only the external-request OAuth scope.
- README now documents factory creation, Script Properties `MAX_BOT_TOKEN` and `MAX_WEBHOOK_SECRET`, one-line `doPost`, `/exec/<secret>` subscription, registry, helpers/upload, `MaxBot.MaxError`, migration, limits (2 messages/answers per second per target and practical 50 MB GAS multipart), cloud-smoke prerequisites, and local-only ignored `.env.local` with `chmod 600` recommendation.
- REFACTORING_PLAN now describes the four-file runtime and marks local stages 0–4 complete; cloud smoke/release remains pending.

## Verification

- `npm test` — 64 passed, 0 failed.
- `node --check` ran for all four runtime files and all three examples; `bot/appsscript.json` parsed successfully.
- Every example was loaded separately into the Node GAS VM loader with non-secret test Script Properties; all loaded successfully.
- Source audits confirmed no forbidden v1 runtime names, old domain, token query, `update.type`/`update.payload`, CommonJS, mutable builder classes, or stale documentation links.
- `git diff --check` passed.

## Concerns

No real Apps Script deployment, subscription, or MAX delivery was attempted. The cloud smoke prerequisites in README and the pending plan stage must be completed before release. No `.env.local` values were read or printed.
