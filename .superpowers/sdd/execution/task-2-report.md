# Task 2 report

## Status

Implemented; verification complete.

## RED evidence

- Command: `node --test test/client.test.js test/helpers.test.js test/upload.test.js test/transport.test.js`
- Result before production changes: 50 tests, 0 passed, 50 failed.
- Expected failure: `TypeError: MaxBot.create is not a function`; helper contracts failed because `MaxBot.button`, `MaxBot.attachment`, and `MaxBot.inlineKeyboard` did not exist; namespace contract showed obsolete public `Bot` and `serializeQuery`.
- A first draft of the unsupported-media test matched the generic word `TypeError` and passed falsely. Its predicate was tightened to the exact future error `Unsupported media type: photo`; RED was rerun before production changes and the test failed as intended.

## GREEN evidence

- Focused command: `node --test test/client.test.js test/helpers.test.js test/upload.test.js test/transport.test.js`
- First GREEN attempt: 50 tests, 46 passed, 4 reported failures. The contract caught one production defect: `removeChatMember` put `user_id` and `block` in a DELETE JSON body rather than query. Two test expectations were corrected without weakening behavior: the command endpoint uses official `PATCH`, and VM-realm arrays are normalized before deep comparison.
- Focused final result: 50 tests, 50 passed, 0 failed.

## Files and surface

- `bot/bot.js`: private synchronous client transport, `MaxBot.create(token)`, all 33 supported client methods, exact path/query/body mapping, and two-step `uploadMedia`.
- `bot/builders.js`: immutable `inlineKeyboard`, seven button factories, and eight attachment factories.
- `bot/utils.js`: private query, deep copy/undefined omission, and camelCase-to-wire option mapping helpers.
- `bot/types.js`: removed obsolete subscription `version` and the Node-only `module.exports` block from GAS runtime sources.
- `test/client.test.js`: table-driven endpoint contracts plus commands/create/surface behavior.
- `test/helpers.test.js`: exact helper shapes, fresh outputs, input non-mutation, and undefined omission.
- `test/upload.test.js`: four media variants, multipart field `data`, unchanged upload URL, official token selection, unsupported type, and visible second-step errors/no retry.
- `test/transport.test.js`, `test/helpers/gas.js`: Task 1 transport checks moved to the exact v2 public entry point and runtime loader includes the replacement helpers.

## Verification

- Runtime syntax checks: `node --check` for `bot/{errors,utils,builders,bot,types}.js` passed.
- Runtime source audit: no `require`, `module.exports`, obsolete token-in-query/domain, public `MaxBot.Bot`/`MaxBot.serializeQuery`, retry, or subscription `version` remains under `bot/*.js`.
- `git diff --check`: passed.
- Full `npm test`: recorded immediately before commit in the final verification pass.

## Doubts

None blocking. Endpoint/query/body shapes were checked against current official `dev.max.ru/docs-api` method pages; the task brief remains the authority for the deliberately exact supported surface. GAS Blob identity is intentionally preserved only for the multipart call; helper payloads are JSON data and are recursively copied.
