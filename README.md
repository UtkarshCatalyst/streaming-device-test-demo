# Streaming device test demo

One test plan per feature, run on **iOS, Android and TV**, with an independent review of the results before anything is checked in.

This is a small proof of concept. The apps, titles and teams are made up. There is no real video.

## The idea

```mermaid
flowchart LR
  P[Plan for a use case] --> S[Skill: write the scripts]
  S --> I[iOS<br>XCUITest]
  S --> A[Android<br>Espresso]
  S --> T[TV<br>Jest and Puppeteer]
  I & A & T --> R[Skill: review the results]
  M[(Mock server's own record)] --> R
  R -- not approved --> S
  R -- approved --> G[Skill: raise the pull request]
  G --> H[A person reviews and merges]
```

A green test only proves that its own assertions passed. So the review compares three things: the plan, what each device showed, and what the server recorded.

## Use cases

| | iOS | Android | TV |
|---|---|---|---|
| UC-01 Find a title and save it to My List | yes | yes | yes, plus focus checks |
| UC-02 Join a live event and vote | yes | yes | yes |
| UC-03 Recover when the home screen fails to load | yes | yes | yes |

Live moments are created on demand. The tests tell the mock server to start the event, score a goal, open the vote or return an error, so nothing waits for a real event.

## Run it

You need Node 20 or newer.

```sh
npm install
npm run test:unit      # the reviewer and the TV focus rules
npm run test:tv        # needs nothing else
npm run test:android   # needs an Android emulator that is already running, and JDK 17
npm run test:ios       # needs a Mac with Xcode, and: brew install xcodegen
npm run review         # needs all three. For one platform: npm run review -- tv
```

To use the TV app by hand, run `npm run server` and open `http://localhost:4600/tv/index.html`. Use the arrow keys, Enter and Escape.

### See why the review matters

```sh
SEEDED_BUG=double-vote npm run test:tv   # all tests pass
npm run review -- tv                     # not approved: the server counted two votes
```

## Where things are

| Folder | What it holds |
|---|---|
| `plans/` | One plan per use case, shared by all platforms |
| `apps/` | The three small apps. iOS and Android tests sit inside their app folders |
| `tests/` | TV tests, and unit tests for the reviewer |
| `server/` | Mock server, with controls for creating moments |
| `scripts/` | Run, review and raise the pull request |
| `.claude/skills/` | The three AI skills |

## Limits

- The TV app is a web app, which is how apps for Samsung and LG TVs are built. It is tested in Chrome, not on a TV. Real TVs have slower processors, older browsers and less memory, so a release would also need real devices.
- iOS and Android run on a simulator and an emulator, not on phones.
- Live updates use polling twice a second. A large service would more likely push them.
