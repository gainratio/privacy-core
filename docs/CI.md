# How the checks run on GitHub

This page explains what runs when you push to this repo, and why releases use their own
workflow files. You only need it if you are changing the CI setup. To run the checks on
your own machine, use `pnpm gate`, as described in
[Getting started for developers](GETTING_STARTED.md).

## What runs

Every pull request and every push to `main` starts one job, called `Dagger`. It also runs
each Monday, and you can start it by hand. [Dagger](https://dagger.io) runs each step in a
container, so the checks behave the same everywhere.

The job does three things, in this order:

1. It runs a guard that our repositories share. The guard makes sure the code being tested
   is exactly the public commit it claims to be, then checks the git history and the
   workflow files. It lives in `github.com/gainratio/ci`, and `dagger.json` pins it to
   commit `03e7c5cb184e3b91fafa1ee65b87e4e0da3df185`.
2. It checks the Dagger script itself (`.dagger/`): lint, types, and its own tests.
3. It runs this repo's own checks: `pnpm gate`, a test of the npm publishing setup, a
   dependency audit, a scan for secrets, and a check of the workflow files.

## Run the same job yourself

From a clean clone of a public commit:

```bash
npm install -g pnpm@11.5.0
pnpm install --frozen-lockfile
dagger develop
DAGGER_NO_NAG=1 dagger call ci \
  --commit-sha="$(git rev-parse HEAD)" \
  --repository=gainratio/privacy-core
```

If your files differ from that public commit, the job stops.

## Releases

Releases use two workflow files in this repo, `release-candidate.yml` and `publish.yml`.
The first builds the npm package and checks it. The second publishes that exact file. The
publishing step gets only the finished package and a short-lived sign-in token from GitHub.
It never checks out or rebuilds the library, so the library's code and its dependencies
never run next to the token.

The shared guard has no npm publishing step today. If one is added later, it has to keep
all of this: publish a finished package without the source, check what is inside it, check
its checksum, publish as the same trusted publisher, and use `npm publish --provenance`.

## Repository settings

Checked on 2026-08-29: `main` required the `Dagger` check, the rule also applied to
administrators, and workflow tokens were read-only by default. There were no repository
rulesets or deployment environments.
