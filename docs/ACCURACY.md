# How well Tareekh understands people

Measured 7 December 2026 with **no keys**: rules only, text in, ten languages. `npm run eval` reproduces it.

Each line is said after a case has been found, and counts as right only if Tareekh recognises the question (next date, last hearing, next step, how long, the order, what to bring, will I win, what should I do, remind me, remind my family, free lawyer, meaning of a term, say it again) or, for a different case's names, searches for that case.

| Test set (290 lines) | Before | After |
|---|---|---|
| Set 1, first score, before its misses were used to improve the rules | 40.0% | 83.4% |
| **Set 2, scored once, rules frozen** | **34.1%** | **92.1%** |
| Set 2: requests for advice or a prediction recognised | 11 of 40 | 40 of 40 |
| Set 2: answered a different question than the one asked | 13 | 3 |

**11 December 2026:** set 2 had slipped to 84.8% (25 lines answered a different question). A later feature offers a reminder after each answer, and any "nahi" in a long question was taken as "no, no reminder", e.g. "pichhli peshi pe ja nahi paya, us din kya hua?". Now only a "no" in the first two words counts as a reply. Set 2: **91.4%**, 5 lines answered a different question; set 1: 99.0%. Finding this meant reading set 2's misses, so set 2 is no longer strictly blind; the fix is one general rule, not tuned to its lines.

The headline number is set 2. Of its 23 misses, in 20 Tareekh did not recognise the question and treated it as a case search.

By language (set 2, of 29): Hindi 28, Bengali 28, Tamil 28, Kannada 28, Marathi 27, Telugu 27, Gujarati 27, English 25, Punjabi 25, Malayalam 24.

## What this does not show

- The lines were **written by an AI model** that had not seen the rules, not spoken by litigants, and no native speaker has checked them.
- It starts from text. Mistakes by speech recognition, noise and dialect are not in it. `eval/audio.mjs` scores real recordings against a running site.
- `eval/blind.json` has been used to improve the rules, so it is now a regression set. `eval/blind2.json` is blind only until someone reads its misses.
