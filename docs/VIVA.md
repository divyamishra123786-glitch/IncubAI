# IncubAI — Viva Voce Questions & Honest Answers

1. **Is this "real AI" or hardcoded rules?**
   It is a real L2-regularized Logistic Regression model trained from scratch via gradient descent in `server/src/engines/logistic.js`, paired with exact dynamic programming (Knapsack), Min-Cost Max-Flow, and Monte Carlo simulation.

2. **Why is the initial dataset synthetic?**
   Real historical incubator outcomes are sensitive and often unavailable at project start. A seeded synthetic generator (`seed=42`, 800 records) lets us demonstrate end-to-end training, calibration, and validation honestly, while tagging every output `dataSource: "synthetic"` until an admin imports real CSV data.

3. **Why Logistic Regression instead of a deep neural network?**
   Incubator datasets have a few hundred rows, not millions. Logistic regression is well-calibrated, resistant to overfitting with L2 regularization, and directly explainable in log-odds per feature.

4. **How does Explainable AI (XAI) work here?**
   Each feature's standardized value $z_j$ multiplied by its learned weight $w_j$ gives its exact log-odds contribution. The intercept plus all contributions sum exactly to the prediction logit.

5. **Why are founders blocked from seeing their model probability?**
   To prevent gaming of inputs, avoid false certainty from probabilistic estimates, and keep human mentors/admins responsible for constructive feedback.

6. **How do you prevent algorithmic bias?**
   Protected attributes (`gender`, `religion`, `caste`, `nationality`, `region`, `age`, `college`, `institute`) are rejected at the API schema layer and never enter `FEATURE_SPEC`.

7. **How is the Monte Carlo runway forecast different from `cash / burn`?**
   Simple division assumes static burn and zero revenue growth. Monte Carlo estimates revenue and burn log-return drift and volatility from $\ge 3$ months of KPIs and runs 5,000 paths to produce P10/P50/P90 bands.

8. **Why require at least 3 months of KPIs for forecasting?**
   With fewer than 3 months, there are fewer than 2 month-over-month transitions, making volatility estimation meaningless.

9. **What happens when a startup is missing mentor evaluations?**
   `features.js` imputes the training mean and sets `missingEvaluation = 1`. `health.js` reduces the `confidence` score rather than silently treating missing components as zero.

10. **Why Multiple-Choice Knapsack instead of greedy funding?**
    Greedy funding can waste budget or miss higher-value combinations (e.g., funding two lean 60% tranches instead of one full 100% tranche). DP finds the exact optimum over discrete units.

11. **How does Knapsack handle large rupee amounts?**
    It auto-scales amounts into at most 5,000 integer units using `Math.ceil` for costs so the budget is never exceeded.

12. **How does Min-Cost Max-Flow match mentors?**
    It models startups, mentors, and capacities as a flow network where edge cost is `100 - fitScore` (skill overlap + mentor availability) and solves via SPFA.

13. **What is Weighted Max-Min Fair Water-Filling?**
    It raises a shared water level $\lambda$ so each startup receives $\text{clamp}(\lambda \cdot w_i, \min_i, \max_i)$, giving struggling startups a bounded uplift, then rounds integers via Largest Remainder.

14. **How do you prove the optimizers are actually optimal?**
    `server/tests/optimization.test.js` tests Knapsack against brute force on 200 random instances and Min-Cost Max-Flow against brute force on 100 random instances.

15. **How is CSRF prevented with cookie-based JWTs?**
    Cookies use `SameSite=Lax`, and every state-changing request must include `X-Requested-With: incubai` and `Content-Type: application/json`.

16. **How can a user immediately revoke stolen sessions?**
    Both `change-password` and `logout-all` increment `tokenVersion` in MongoDB, which is checked on every request.

17. **What prevents NoSQL injection in login or search?**
    Zod `.strict()` schemas reject objects where strings are expected, and search inputs are escaped with `escapeRegex` before `$regex`.

18. **How is the Audit Log tamper-resistant?**
    All fields are `immutable: true` and Mongoose hooks/methods for `update*` and `delete*` throw an error.

19. **What happens if the optional Gemini narrative API fails or times out?**
    `narrative.js` enforces a 10s timeout, sends only numeric facts and a generic alias (`"Startup A"`), validates with Zod, and falls back to the deterministic template provider on any error.

20. **What are the main limitations of IncubAI?**
    Synthetic initial data, small cohort sample sizes, correlation vs. causation, and potential model drift over time.
