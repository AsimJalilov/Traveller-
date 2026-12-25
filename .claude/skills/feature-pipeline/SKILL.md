---
name: feature-pipeline
description: Build a TravelApp feature end to end with the project's agents in order - product-analyst (spec), ux-designer (design), developer (code), ux-designer (review), qa-engineer (test and fix) - then commit, push and report. Use when the owner asks for a new feature or change and wants it done step by step, e.g. "/feature-pipeline <idea>".
---

# Feature pipeline

Run the project agents one after another for the owner's idea in `$ARGUMENTS`. You are the
coordinator: you start each agent with the Agent tool, read its report, pass the next agent what
it needs, and talk to the owner. Agents cannot start other agents, so every step goes through you.

The owner writes in Azerbaijani: talk to them in Azerbaijani, short and plain. Agent prompts and
specs are in English.

## Steps

1. **Analyse** - start `product-analyst` with the idea, word for word, and today's date.
   - If the spec is BLOCKED by a ground rule, tell the owner why and the allowed alternative, and
     stop until they decide.
   - Otherwise show the owner a five-line summary and the owner decisions needed, each with the
     recommended answer. `CLAUDE.md` asks to wait for the owner's OK before building, so ask once:
     build with the recommended answers, or change something. If the owner already said to go
     without stopping ("dayanmadan", "soruşmadan"), use the recommended answers and continue.
2. **Design** - start `ux-designer` in design mode with the spec path.
3. **Build** - start `developer` with the spec path. If it reports a question, answer it from the
   spec or ask the owner.
4. **Review** - start `ux-designer` in review mode with the spec path and the list of changed
   pages and screens. If there are Must fix or Should fix findings, start `developer` again with
   exactly those findings, then review once more. At most two rounds; list anything left.
5. **Test** - start `qa-engineer` with the spec path. It runs every check, fixes bugs and reports.
6. **Ship** - check `git status` holds only intended changes and no `.env`, add a progress line to
   `CLAUDE.md`, commit (message ends with the attribution lines the session gives), push, and
   watch CI until it passes; if CI fails, start `qa-engineer` with the failing log.
7. **Report** to the owner, in Azerbaijani: what was built, what is mocked, what needs a real key
   or a decision, what was tested and what could not be tested here, and screenshots if the
   reviewer saved them.

## Rules

- One feature per run. If the idea is several features, ask the owner which comes first.
- Do not skip QA, and do not report something as tested if no agent ran it.
- If an agent fails or returns nothing useful, retry it once with a clearer prompt, then tell
  the owner what is stuck.
