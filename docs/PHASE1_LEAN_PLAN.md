# Phase 1 Lean Architecture Checklist

> Guardrails for shipping the manually operated MVP without locking ourselves into unnecessary complexity.

## Purpose

- Validate the educational value of the bait-and-reveal experience using a tiny set of curated posts.
- Keep the automation surface area minimal until we have evidence that users engage and learn.
- Document choices so later contributors understand the intentional constraints.

## Scope Boundaries

- **Platforms**: Facebook Pages only; X/Twitter and others stay stubbed behind interfaces.
- **Providers**: One text LLM + one image generator. Adapters exist as placeholders but return `notImplemented` errors.
- **Content Ops**: Headlines and imagery generated manually or via CLI scripts; posting executed manually from the dashboard.
- **Analytics**: Log core events (`headline_view`, `reveal_scroll`, `cta_click`) into a single Supabase table. No dashboards or A/B comparisons yet.

## High-Level Flow

1. Curator selects a trending topic (manual research).
2. Curator drafts left/right headlines and uploads supporting image files.
3. Admin dashboard stores the headline bundle and auto-generates the educational landing page using reusable copy blocks.
4. Curator manually posts the approved bundle to Facebook using provided share links.
5. Supabase captures click-through and engagement events; weekly review meeting decides whether to iterate or automate.

## Architecture Guardrails

- **DI Discipline**: Keep only the providers required for Phase 1 in the container. New adapters must pass a `Complexity Review` before registration.
- **Feature Flags**: Wrap automation jobs (`cron_posting`, `auto_headline`) in config flags defaulted to `false`. CI should block merges that enable them without tests + runbooks.
- **Integration Tests**: Nightly job runs an end-to-end happy-path test (seed topic → rendered landing page → analytics write). No branching logic beyond the golden path.
- **Config Surface**: Phase 1 `.env` exposes only Supabase + manual auth secrets. Additional provider keys live in `.env.future` as documentation but stay unused.
- **Observability**: Single `AppLogger` service writing to console + Supabase `logs` table; error alarm triggers Slack/email when posting pipeline fails.

## Operational Checklist

- Weekly ops cadence reviews analytics table exports, resolves runbook TODOs, and re-validates ethical guidelines.
- Every new content template requires sign-off from ethics reviewer before it is published.
- Roll back playbook: disable feature flags, revoke API keys, publish "pause" banner on landing pages.

## Exit Criteria to Enter Phase 2

- ✅ 10+ campaigns completed end-to-end without manual workarounds.
- ✅ ≥30% of visitors scroll past the manipulation breakdown section.
- ✅ Engineering retro affirms current abstractions are still lightweight.
- ✅ Ops confirms we can manage workload without automation.

If any criterion fails, extend Phase 1—do not introduce new providers or automation paths until the gap is resolved.
