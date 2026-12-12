# Phase 5 — usage allowances, alerts and enforcement QA

## Defaults and pricing safety

- [ ] Open Plan & billing as the platform administrator.
- [ ] Confirm Starter, Growth and Business all show unlimited requests, unlimited tokens, no estimated-spend cap and enforcement Off.
- [ ] Confirm prices remain Starter $8/month, Growth $18/month and Business $48/month.
- [ ] Confirm first-payment discount and Flutterwave checkout behavior are unchanged.
- [ ] Confirm all three default allowances can be edited only by the platform administrator.

## Organization budgets and roles

- [ ] Sign in as an organization owner/admin and open Plan & billing.
- [ ] Set a lower organization-level request, token and estimated-spend limit.
- [ ] Confirm blank organization values inherit the plan's limits.
- [ ] Confirm an organization cannot raise a limit above its plan allowance.
- [ ] Confirm members can see only the usage view available to their role and cannot change budgets.
- [ ] Confirm users from another organization cannot read the policy or alerts.

## Warnings and spending

- [ ] In a test organization, set thresholds such as 50,80,90,100 and enforcement Warn.
- [ ] Generate usage that crosses a threshold and verify one in-app alert appears for that period/metric/threshold.
- [ ] Confirm warning mode does not stop an otherwise valid AI request.
- [ ] Acknowledge an alert and confirm its state is retained after refresh.
- [ ] Confirm supported model prices are shown as estimates with an estimate disclaimer.
- [ ] Confirm unknown model prices remain unavailable, never zero or guessed.

## Hard enforcement

- [ ] In a non-production/test organization, set a very low request cap and enforcement Block.
- [ ] Use the allowance and make one additional AI request.
- [ ] Confirm the additional request is rejected before the provider API is called.
- [ ] Confirm the UI displays an understandable usage-limit message.
- [ ] Test token allowance enforcement with a message large enough to exceed the conservative preflight estimate.
- [ ] Add a spend cap with a model whose price is not maintained and confirm Block mode fails closed before calling that provider.
- [ ] Confirm failed provider attempts count against request allowance but do not fabricate token usage or cost.
- [ ] Confirm successful requests finalize the reservation with actual provider input/output tokens.
- [ ] Confirm concurrent reservations cannot both spend the same remaining allowance.

## Regressions

- [ ] Test a successful AI conversation and verify both messages are saved.
- [ ] Confirm Gemini, OpenAI and Anthropic health checks still work.
- [ ] Confirm approvals remain reviewable after usage limits are reached.
- [ ] Confirm plan changes and Flutterwave billing prices are unchanged.
- [ ] Test 360px, 390px, 412px and desktop Plan & billing layouts.


## Trial credit balance accuracy

- [ ] For a trial account, confirm the usage card shows the remaining AI credit separately from the original trial allowance and estimated amount used.
- [ ] Generate a successful AI response and refresh Plan & billing; confirm remaining credit decreases by the recorded provider cost without rounding sub-cent usage to zero.
- [ ] Simulate a provider failure after partial token usage in a non-production test account; confirm its recorded partial cost is included in the displayed estimate and remaining trial credit.
- [ ] Confirm the displayed remaining balance never becomes negative and reaches $0.0000 when the allowance is exhausted.
- [ ] Confirm paid subscriptions do not display a trial remaining-credit balance.
