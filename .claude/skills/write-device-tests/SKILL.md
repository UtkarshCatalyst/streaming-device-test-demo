---
name: write-device-tests
description: Write or update the iOS, Android and TV test scripts for a use case from one plan in plans/. Use when asked to add, change or automate a use case.
---
# Write device tests

One plan, three scripts. A use case is not done until it exists on iOS, Android and TV.

1. **Start from the plan.** Read `plans/UC-xx-*.json`. If there is none, write it first and show it to the person before writing scripts. A plan has:
   - `risk`: what goes wrong for a member if this breaks. If you cannot name one, question whether the test is worth having.
   - `steps`: each has an `id`, what to `do`, and either `expect` (exact text) or `max` (a number, for timing).
   - `only`: for steps that exist on one platform, such as TV focus.
   - `server`: what the server must hold at the end.
2. **Check that the apps can be tested.** Each element needs the same id on all three: `data-testid` on TV, `tag` on Android, `accessibilityIdentifier` on iOS. Add missing ids to the apps. Never locate by position or by translated text.
3. **Create moments, do not wait for them.** Use the `/test/...` half of `server/server.js` to start an event, score, open a vote or fail a request. If a moment cannot be created, add a control there.
4. **Write the three scripts** next to the existing ones, using their helpers:
   - iOS, XCUITest: `apps/ios/UITests/UseCasesTests.swift`
   - Android, Espresso: `apps/android/app/src/androidTest/java/com/example/demostream/UseCasesTest.kt`
   - TV, Jest and Puppeteer: `tests/tv/use-cases.test.js`. Use remote keys only (arrows, Enter, Back). Never click. Check what has focus when a screen opens and after Back.
5. **Every step calls `check`** with the use case id and the step id. Each script ends with `/test/finish`. Without that evidence the review fails.
6. **No fixed sleeps.** Use the helpers that wait for a condition.
7. **Run what this computer can run:** `npm run test:unit`, `npm run test:tv`, `npm run test:android`, `npm run test:ios`. Say plainly which ones you could not run.

Then use the `review-test-run` skill. Do not decide yourself that the run was good.
