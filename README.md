# dbt Cloud Reference

A fictional analytics engineering workspace inspired by dbt Cloud. Explore a seeded project and dependency graph, edit model SQL, manage tests and documentation, and run deterministic simulations against an allow-listed local graph.

## Local setup

Requirements: Node.js 22+ and MongoDB 8+.

```bash
cp .env.example .env.local
npm install
npm run seed
npm run dev
```

Open [http://127.0.0.1:4024](http://127.0.0.1:4024). `npm run seed` is repeatable and only upserts the named demo project and its fixtures; it never drops a database or collection.

## Safety and scope

This is a local-only, single-user reference. SQL is stored and displayed as text but never executed. Runs and tests are deterministic simulations over seeded model IDs; no warehouse, dbt Core, credential storage, or external integration is present. Keep the service bound to loopback.

## Validation

```bash
npm run lint
npm run typecheck
npm run build
```

For the browser workflow smoke (Chrome and the app server must be running):

```bash
npm run test:smoke
```

Set `BASE_URL` to target a different local app URL. The smoke restores any edited SQL, documentation, and test state it uses.

