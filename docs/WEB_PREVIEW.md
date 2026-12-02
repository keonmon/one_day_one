# Expo Web preview

The `Expo Web Deploy` workflow exports the app and publishes the `main` build to GitHub Pages. The `Expo Web Branch Preview` workflow publishes pushed branches to a branch-specific URL and adds that URL to the Actions run summary. The `Expo Web PR Preview` workflow builds same-repository pull requests, posts a preview URL and QR code in the PR, and removes the preview when the PR closes.

## One-time GitHub Pages setup

In the repository, open **Settings → Pages**, choose **Deploy from a branch**, select the `gh-pages` branch and `/ (root)`, then save. GitHub Actions must also be allowed to write to the repository so it can update the Pages branch and post PR comments.

After the first deployment, the main preview is available at `https://keonmon.github.io/one_day_one/`. A pushed branch preview uses `https://keonmon.github.io/one_day_one/branch-preview/<branch-name>/`; the exact link appears in that Actions run summary. Pull request previews use `https://keonmon.github.io/one_day_one/pr-preview/pr-<number>/` and are posted automatically as a PR comment. This preview workflow handles pull requests from branches in this repository; fork pull requests are not deployed.

GitHub Pages sites are public. Do not put credentials, private data, or production secrets in a preview. Browser previews store their challenge data in that browser's local storage and do not schedule native notifications. iOS and Android continue to use SQLite and native notifications.
