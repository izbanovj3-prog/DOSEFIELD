# Decisions only the author can make

Written 23 December 2026 by the AI assistant (Claude, Claude Code) on branch `research/overnight-audit-improvements`.
Nothing below has been decided or filled in by the assistant. Each file listed stays provisional until the author answers.
Updated the same day in the final closure pass: checklist added, items 1, 6, 7 and 8 refreshed, item 9 new. Completion pass: item 10 new,
items 6 and 7 refreshed. Short answer form in Russian: [AUTHOR_INPUT_REQUIRED.md](AUTHOR_INPUT_REQUIRED.md).

**Checklist.** "Before merge" means that the merged text could be wrong without the answer.

| # | Question | Answer needed | Before merge? |
|---|---|---|---|
| 1 | How many authors, and who? | names; who did each row of Table 9 | yes |
| 2 | Which grade, for which school year? | one grade; keep or drop "Built independently" | yes |
| 3 | What did the supervisor do? | one or two sentences, or "no supervisor" | yes |
| 4 | What did you do yourself, and what did the AI do? | `AI_USAGE_LOG.md` §1–§3 in your own words | yes |
| 5 | Revise the SSRN title and text? | yes / no for each proposed line | no |
| 6 | Do you approve the public texts? | read the diff; approve or list changes; allow a push | yes |
| 7 | Do the numbers match the papers? | tick each source against the paper | yes, the five factors |
| 8 | Which Daryn draft is the base? | this branch or pull request 10 | no, but before submission |
| 9 | Reword two English sentences on the site? | **decided: yes, done** | — |
| 10 | A2–A5: merge with A1? Which rules for П3 and П4? | see item 10 | yes, the first part |

## 1. One author or two

- **Inconsistent:** `README.md` ("Author", one name), `CITATION.cff` and the SSRN preprint name one author. `rknp/daryn_selfscore.md`
  (technical note 2, list of open items) says the submitted work has two authors. The draft has columns "Автор 1" and "Автор 2".
  `CONTEXT.md:10` says two school-student authors, and `METHODS.ru.md` speaks of a decision of "авторов" (plural).
- **Why the AI cannot decide:** the repository holds no record of who worked on what, and the commit signature does not show it (item 4).
- **Needed:** the names of all authors as in the competition application, and who did each row of Table 9.
- **Provisional:** `paper/DOSEFIELD_Daryn_v_next.md` and `.docx` (title page, Table 9), `README.md`, `CITATION.cff`,
  `rknp/stand_layout_135x125.md`, `rknp/stand_135x125.pdf`, `rknp/jury_defense_sheet.md` (question "Ты сделал это один?"),
  `rknp/daryn_selfscore.md`.

## 2. Grade and school year

- **Inconsistent:** `README.md` says "Built independently (Grade 10)"; `rknp/passport_skeleton.md` says grade 10 "at the time of the README";
  `rknp/daryn_selfscore.md` says the submitted work states grade 11.
- **Why the AI cannot decide:** it is a personal fact.
- **Needed:** the grade for the current competition, and whether README keeps grade 10 as the grade at the time of the NASA Stardance entry.
  Decide also whether "Built independently" stays, given items 1, 3 and 4.
- **Provisional:** `README.md`, `rknp/passport_skeleton.md`, the title page of the draft, the stand banner.

## 3. Credit for the supervisor

- **Inconsistent:** the draft, the passport and the stand reserve a place for a supervisor. README, `CITATION.cff` and SSRN name none.
- **Why the AI cannot decide:** no file describes what the supervisor did.
- **Needed:** name, position, and what the supervisor actually did. It must agree with the supervisor's written review.
- **Provisional:** the title page, acknowledgements and Table 9 of the draft; the stand.

## 4. AI disclosure: `AI_USAGE_LOG.md` §1–§3

- **Inconsistent:** the log lists the assistant's sessions (§0), but the author's own part (§1.1–§1.4, §2, §3) is empty. Yet
  `paper/paper.md` (JOSS draft, "AI usage disclosure") already states that all scope and physics choices were made by the author and that
  every AI output was reviewed by the author. The log does not support that yet. At least 24 AI or AI-assisted commits carry the author's signature
  (§0.1, §0.2), and the history was rewritten on 18 July 2026.
- **Why the AI cannot decide:** only the author knows what they decided, understood and checked.
- **Needed:** answers in the author's own words to the questions now placed next to each empty field; confirmation that the PSTAR tables of
  the five materials were typed in by hand (§1.3); whether the paragraph in `paper/paper.md` is true as written.
- **Provisional:** `AI_USAGE_LOG.md`, "Tooling & AI-assistance disclosure" in `README.md`, `paper/paper.md`, the acknowledgements of the draft.

## 5. SSRN title and text

- **Inconsistent:** the preprint title says "Validated Against NIST PSTAR and MSL/RAD". The repository now says "compared with".
- **Why the AI cannot decide:** the preprint is published under the author's name.
- **Needed:** accept, change or reject each line of `research/overnight/SSRN_PROPOSED_CORRECTIONS.md`, and decide whether to post a revision.
- **Provisional:** nothing in the repository. The bibliography of the draft (item 7) keeps the published title and must follow any new one.

## 6. Public-facing changes that have not been submitted

- **What changed:** README, METHODS (both languages), the generated report, website strings, Fig. 8 and Fig. 10, the stand layout, the jury sheets
  and the Daryn draft.
- **Why the AI cannot decide:** the author must be able to defend every sentence. Pushing, merging and deploying need explicit permission.
- **Needed:** read the diff; approve it or name what to change; then say whether to push, merge and deploy. The commits of the completion pass are local.
- **New in the completion pass:** the thickness notice on the site (`src/ui/i18n/en.ts`, `ru.ts`), METHODS §2, §5, §10.1, §13 items 7 and 12, three README lines,
  the source line of the generated report, `CITATION.cff`.
- **Provisional:** all files listed in `research/overnight/A1_FINAL_RESOLUTION_REPORT.md`, section 2, and in
  `research/overnight/A1_FINAL_CLOSURE_REPORT.md`, section 4. New in the closure pass: every text that set the dose beside NASA's 600 mSv limit.

## 7. Values from papers that a person must check

- **Why:** project rule: literature data are entered or confirmed by a person. The assistant opened the papers, but that does not replace this step.
- **Needed:** check the table in section 4 of `research/overnight/A1_FINAL_RESOLUTION_REPORT.md` against the papers. First: the silicon-to-water factors
  1.21, 1.24, 1.30, 1.33 and 1.38. Then the NASA limit: NASA-STD-3001 Vol. 1 Rev. C, requirement V1 4030, page 39. Then find library copies of
  He & Price (1994) and Chen et al. (1994) for r₀ = 1.35 fm, b = 0.83, and of Zeitlin et al. (2013) and Köhler et al. (2015). The current status of
  every source is in `research/overnight/A1_FINAL_CLOSURE_REPORT.md`, section 2.
- **Provisional:** the range 37–60 % in Fig. 8 and in the texts; the source line of the constants in `METHODS.md`.

## 8. Two versions of the Daryn draft

- **Inconsistent:** branch `claude/daryn-v-next-draft` (pull request 10) has a fuller bibliography for [4], [6], [9], [15], [16] and a comment
  on the phrase "в два раза — не редкость [4]". This branch now says that [4] concerns the surface of Mars, close to variant "А" of that comment. It also has the Artemis I paragraph and reference [17], so the later numbers differ by one.
- **Why the AI cannot decide:** merging was not authorised, and the comment is addressed to the author.
- **Needed:** which text is the base. Suggested: this branch's numbering and [17], plus the bibliography and the comment of pull request 10.
- **Provisional:** `paper/DOSEFIELD_Daryn_v_next.md` and `.docx`.

## 9. Two English sentences on the site — decided

- **Author's decision, 23 December 2026:** reword both sentences and update the test's fixture.
- **Done:** the site now says "… ~0.70 Sv of dose equivalent from cosmic radiation, above the 600 mSv mark used here for scale" and "17% above the
  600 mSv mark (704 mSv of dose equivalent)". The numbers and their formats are the same. The approval is recorded in
  `test/ui/fixtures/format_calls.approved_rewordings.json`; the original fixture is not edited.

## 10. A2–A5

- **State:** [completion report](research/FINAL_PROJECT_COMPLETION_REPORT.md). The code is on the same branch as A1. No person has reviewed it.
- **Merge:** do A2–A5 go in together with A1? They change no number. A2 changes the site: one notice.
- **П3:** accept, change or drop the six rules in `research/overnight/A3_ADDENDUM_1_DRAFT.md` **before** opening the dose values, and say what you have
  already seen. The AI must not commit an addendum: it states what the author knew.
- **П4:** approve, change or drop `research/overnight/A4_P4_PREREGISTRATION.md`. Until then П4 is not a hypothesis of the project.
- **A5:** name two people, not the author, who will read figure 4 of reference [3].
- **Frozen folder:** the comment in `data/gcr/matthia2013.ts` calls the model a copy of Badhwar–O'Neill, which is wrong. May the comment alone be corrected?
