---
name: raise-test-pr
description: Check in reviewed iOS, Android and TV test scripts and raise a pull request. Use only after review-test-run has approved the run.
---
# Raise the pull request

1. Confirm that `review-test-run` approved the run, including the screenshots.
2. Run `node scripts/raise-pr.js tests/<short-name> "<title>"`. It refuses when the review failed, when a platform is missing, or when any plan, app, server or test file changed after the review. If it refuses, fix the cause. Do not commit and push around it.
3. If this computer cannot run all three platforms, push the branch as `tests/<short-name>` instead. GitHub runs all three and the review. Open the pull request only after the "Review results" check passes.
4. Give the person the link. Do not merge. A person reads the scripts and decides.
