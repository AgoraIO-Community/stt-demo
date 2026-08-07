# Contributing

Thank you for improving STT Demo. This repository accepts bug fixes, focused
feature improvements, documentation updates, and issue reports that help
maintainers reproduce problems.

## Before You Start

- Search existing issues and pull requests before opening a duplicate.
- Keep changes focused. Separate unrelated fixes into separate pull requests.
- Do not include secrets, private credentials, customer data, or confidential
  support details in issues, commits, screenshots, logs, or pull requests.
- Describe security-sensitive findings without including live credentials or
  private user data.

## Repository Setup

Install dependencies from the checked-in lockfile:

```bash
bun install --frozen-lockfile
cp env.example apps/web/.env
```

Replace placeholder values in `apps/web/.env` with credentials for a dedicated
development project. Never commit that file.

Start the web application:

```bash
bun run dev:web
```

The development server is available at <http://localhost:3000>.

## Code Contributions

- Use TypeScript, React function components, and ESM imports.
- Follow the existing route, component, and server-helper patterns.
- Keep secrets and credential-dependent operations on the server. Only values
  intended for browser use may use the `VITE_` prefix.
- Do not manually edit generated files such as `apps/web/src/routeTree.gen.ts`
  unless route generation requires the change.
- Add focused tests when changing behavior. The current source package does not
  include an established automated test suite, so document any test coverage
  added with the change.

## Verification

Choose checks based on the files and behavior changed. The standard repository
checks are:

```bash
bun run check:web
bun run build:web
```

If the change adds or updates tests, run:

```bash
bun run test:web
```

For visible UI changes, also verify the affected flow in a browser at desktop
and mobile widths. Include the commands run and their results in the pull
request.

## Pull Requests

Pull requests should include:

- A concise summary of the change.
- Linked issues, if applicable.
- Verification commands and results.
- Screenshots or screen recordings for visible UI changes.
- Notes about configuration, compatibility, migration, or follow-up work.

By contributing, you agree that your contributions are licensed under the
repository's [Apache License 2.0](LICENSE).
