---
name: review-test-run
description: Review the results of an iOS, Android and TV test run against the plan, and decide whether the scripts can be trusted. Use after running device tests and before raising a pull request.
---
# Review a test run

Your job is to find a reason to say no. A green run is a claim, not proof.

1. Run `npm run review`. It compares the plan, what each device showed, and the server's own record. Its answer is final when it says no. Never edit `results/`, the plan or the reviewer to get a yes.
2. If it says yes, look for what a script cannot see:
   - Open the screenshots in `results/<platform>/`. Does each one show what its step claims? Look for cut-off text, overlapping items and, on TV, a missing focus highlight.
   - Read the three scripts side by side. Do they really do the same steps? Does any of them skip an action or check a value that can never be wrong?
   - Compare the timing numbers between platforms. One that is far slower deserves a question even when it is under the limit.
3. If it says no, sort each problem into one of these and give the evidence:
   - **App bug**: the screen or the server is wrong. Leave the test alone and report it.
   - **Script bug**: the app is right, and the script looked in the wrong place or too early. Send it back to `write-device-tests`.
   - **Environment**: the emulator, simulator or server did not start. Run it again once. If it passes, say that it was unstable. Do not hide it.
4. Report a table of use case by platform, then your concerns, then one line: approved or not approved.

If approved, use the `raise-test-pr` skill.
