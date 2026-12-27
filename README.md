# Streaming device test demo

This project shows how to test the same feature on **iOS, Android and TV** together, and how to be sure that a passing test really means the feature works.

It has three small streaming apps, one test plan per use case, a test script for each platform, and a reviewer that checks the results before any script is checked in.

It is a small proof of concept. The app, titles and teams are made up, and there is no real video.

| Home screen, with the remote on Harbor Lights | Live match, with a vote open |
|---|---|
| ![TV home screen with one tile highlighted](docs/images/tv-home.png) | ![TV live screen showing the score and two vote buttons](docs/images/tv-live-vote.png) |

These are screenshots of the TV app, taken by the tests.

## The problem

A streaming service has the same feature on phones and TVs, but each platform has its own app, its own test tool and its own ways to break. Two things often go wrong:

1. **The platforms drift apart.** A feature is tested well on one and poorly on another.
2. **Green does not mean good.** A test passes because the screen looked right, while the server did something wrong.

This project answers the first with one shared plan per use case, and the second with an independent review.

## The use cases

Each one runs on all three platforms. The full plans, with the exact text expected at every step, are in [`plans/`](plans).

**UC-01: Find a title and save it to My List**
Open the app, check the three rows, open Harbor Lights and add it to My List. The server must then hold exactly that title. On TV, the test also checks what is highlighted when the app opens, and that Back returns to the same tile.

**UC-02: Join a live event and vote**
Open a match before it starts. The test then starts the match, scores a goal and opens a vote. The app must show each change, and the vote must appear within 5 seconds. The test votes for Rivers, and the server must hold exactly one vote.

**UC-03: Recover when the home screen fails to load**
The server answers with an error. The app must say so and offer Try again, and that must bring the home screen back.

## How the system works

```mermaid
flowchart TB
  P[1. Plan<br>one file per use case] --> S[2. Scripts<br>written for each platform]
  S --> I[iOS app<br>XCUITest]
  S --> A[Android app<br>Espresso]
  S --> T[TV app<br>Jest and Puppeteer]
  M[3. Mock server<br>feeds the apps, creates moments] <--> I & A & T
  I & A & T --> E[4. Evidence<br>what each device showed]
  M --> E
  E --> R{5. Review<br>plan = device = server?}
  R -- no --> S
  R -- yes --> G[6. Pull request]
  G --> H[A person reads and merges]
```

1. **Plan.** Says what could go wrong, the steps, what must be on screen at each step, and what the server must hold at the end.
2. **Scripts.** The same steps, written in each platform's own test tool. Phones are driven by taps, and the TV only by remote-control keys.
3. **Mock server.** A small stand-in for the real service. Tests tell it to start a match, score, open a vote or fail, so nothing waits for a real event. Each platform has its own data, so all three can run at once.
4. **Evidence.** At every step the script records what it saw and takes a screenshot. The server adds its own record, which a test cannot change.
5. **Review.** [`scripts/review.js`](scripts/review.js) compares the plan, the evidence and the server's record. Missing evidence is a failure, so a skipped test cannot pass.
6. **Pull request.** [`scripts/raise-pr.js`](scripts/raise-pr.js) refuses if the review failed, a platform is missing, or a plan, app, server or test file changed after the review. A person always makes the final decision.

### The AI skills

Three skills in [`.claude/skills/`](.claude/skills) let Claude Code do the work in this order:

| Skill | What it does |
|---|---|
| `write-device-tests` | Turns one plan into scripts for iOS, Android and TV |
| `review-test-run` | Runs the review, looks at the screenshots, and sorts each failure into app bug, script bug or environment |
| `raise-test-pr` | Checks in the scripts and raises the pull request, only after approval |

The pass or fail decision is ordinary code with its own tests, not an AI opinion.

## Where the tests run

Every push to `main` or a `tests/` branch, and every pull request from another branch, runs all three on GitHub's machines. The results are under the **Actions** tab.

| Platform | Runs on | Where |
|---|---|---|
| iOS | iPhone simulator | GitHub Mac machine |
| Android | Android 14 emulator | GitHub Linux machine |
| TV | Chrome at 1920 x 1080, with remote-control keys | GitHub Linux machine |
| Review | After the other three finish, using their results | GitHub Linux machine |

To see the screenshots and evidence, open a run and download `results-ios`, `results-android` or `results-tv` at the bottom of the page. `review` holds the verdict.

## Run it on your computer

You need Node 20 or newer.

```sh
npm install
npm run test:unit      # the reviewer and the TV focus rules
npm run test:tv        # needs nothing else
npm run test:android   # needs a running Android emulator, and JDK 17
npm run test:ios       # needs a Mac with Xcode 15.3 or newer, and an iPhone simulator
npm run review         # needs all three. For one platform: npm run review -- tv
```

To use the TV app by hand, run `npm run server` and open `http://localhost:4600/tv/index.html`. Use the arrow keys, Enter and Escape.

### Watch the tests and record a video

Use `watch` in place of `test`. The app appears on screen, each step is followed by a short pause, and a video is saved in `videos/`.

```sh
npm run watch:tv
npm run watch:android
npm run watch:ios
```

No Mac or emulator at hand? In the **Actions** tab, choose **Record videos**, then **Run workflow**. The videos are at the bottom of the finished run.

### See why the review matters

The mock server can be started with a planted bug that counts every vote twice:

```sh
SEEDED_BUG=double-vote npm run test:tv   # every test passes
npm run review -- tv                     # not approved: the server holds two votes
```

The screen says "Thanks, your vote is in", so the test is happy. Only the review notices.

## Where things are

| Folder | What it holds |
|---|---|
| [`plans/`](plans) | One plan per use case, shared by all platforms |
| [`apps/ios/`](apps/ios) | iPhone app in Swift, with its tests in `UITests` |
| [`apps/android/`](apps/android) | Android app in Kotlin, with its tests in `app/src/androidTest` |
| [`apps/tv/`](apps/tv) | TV app in JavaScript |
| [`tests/`](tests) | TV tests, and unit tests for the reviewer |
| [`server/`](server) | Mock server |
| [`scripts/`](scripts) | Run, review and raise the pull request |
| [`.github/workflows/`](.github/workflows) | Runs everything on GitHub |

## Limits

- **No real devices.** The TV app is a web app, which is how apps for Samsung and LG TVs are built, but it is tested in Chrome. Real TVs are slower and run older browsers, so a release would also need real TVs and phones.
- **No Apple TV, Android TV or Roku.** Each would need its own app and script, following the same plans.
- **No video.** Start time, buffering and picture quality are not covered.
- **Updates are polled** twice a second. A large service would more likely push them.
