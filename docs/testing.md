# Testing guidelines

Used by the test session (`/write-tests`) and the review session (`/review`).

## Principle

**Test behaviour, not implementation.** A good test fails when a user-visible behaviour
or a function's contract breaks, and keeps passing through a harmless refactor.
Every test must map to an acceptance criterion or an edge case in the plan. Put the
criterion number in the test name, e.g. `it("AC3: shows 'Email is required' when email is empty")`.

## Do test

- Logic with branches, calculations, transformations and validation rules.
- Edge cases: empty, missing or invalid input, boundaries, error paths, failed requests.
- User interactions and their visible results: what the user sees, or what gets sent.
- Integration points: API handlers' request → response contract, data persistence.

## Do NOT test (irrelevant tests: never write them)

- Constants, config values, enums or static data ("`MAX_ITEMS` equals 10").
- That a variable or prop holds the value it was just given; trivial getters and setters.
- Type definitions, or anything the type checker already guarantees.
- Framework or library behaviour (that React renders, that the router routes, that `fetch` works).
- Internal details: private state, call counts of internal helpers, CSS class names.
- Snapshots of static markup.
- Mocks that only check the mock was called with what the test itself passed in.

## Quality bar

- Deterministic: no real network, no uncontrolled time or randomness, no dependence on test order.
- Few meaningful tests beat many shallow ones.
- Use the project's existing test helpers and conventions.
- Every key test passes the mutation check below. **A test that cannot fail is deleted.**

## Mutation check (proving a test can fail)

For each key test (at least one per acceptance criterion):

1. `git status --porcelain -- <source-file>` must print nothing (the file is committed and unchanged).
2. Introduce the smallest change that breaks the behaviour (flip a condition, return early, drop a field).
3. Run only that test and confirm it **fails for the expected reason**.
4. Restore the file: `git checkout -- <source-file>`.
5. **Verify it is back to the original state:** `git diff --exit-code -- <source-file>` must print
   nothing and exit 0. Then re-run the test and confirm it passes.
6. Record the check in the plan's "Mutation checks" table.

**IMPORTANT: Never commit while a mutation is in place. Never go on to the next step before step 5 succeeds.**
The Stop hook also refuses to finish the test phase while any application file differs from
the implementation commit.

## When a test finds a real bug

Do not fix application code in the test session. Add an entry to `docs/BUGS.md`, mark the
test as skipped with a reference (e.g. `it.skip(... // BUG-003)`), note it under the plan's
"Test cases" section, and tell the user. The reviewer will treat it as a blocker.
