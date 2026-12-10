---
title: Why ilm will change the token economics, and how I made it
date: 2026-11-24
description: ilm turns the work an agent finishes into checked, reusable actions, then folds those actions into answers for jobs it has never seen.
draft: false
pinned: true
image: media/ilm-start/cover.jpg
stamp: media/ilm-start/stamp-sunrise.jpg
---
ilm, short for **iterative learning model**, is a runtime I built that makes AI agents cheaper the more they work. When it meets a new kind of job, a large model writes a short script for it. ilm checks the script and saves it as an action. Every later job of that kind is a replay, with no large model involved.

I show the idea on file tasks, a self-driving car and a parkour robot. Then I describe the composer: how ilm answers new jobs using actions it already has, with addresses, learned contracts, an effect model, practice runs and compression. I cover what it means for coding, and end with where I think it goes next: a stronger hidden state for more creative retrieval.

## Learn once, then replay

Most agents solve every task from scratch, even if they solved the same kind of task a minute ago. ilm works differently. When a new kind of job arrives, a large model writes a general, typed program for it. I call this an **action[^t1]**. ilm checks it and saves it. When a similar job arrives later, ==ilm replays the saved action== and does not ask the model again.

[^t1]: **action**: A saved, typed program for one kind of job. Its inputs (file, column, output) change from job to job, so one action covers all of them.

In ilm, ==a script and an action are the same thing==. What the large model writes to solve a job is a short script. Once the script has run and passed its checks, ilm saves it with its fixed values turned into parameters. From then on it is an action ilm can call.

![A new job leads to a question: done this kind before? Yes leads to replaying the saved action. Partly leads to building it from old parts, the new composer. No leads to the big AI writing a new action. All three lead to running it safely, checking the result and saving it.](../media/ilm-start/figure-01.svg "**Figure 1.** What happens to each job.")

Four parts make this safe and cheap:

- **Typed actions.** An action like "sum a column per group and save it as JSON" takes the file, the column and the output path as inputs. One action covers every job of its kind.
- **A decision model[^t2].** A small, cheap model (Jev) makes the judgement calls. It picks the action that fits, fills in its inputs from the job's wording and reviews the result.
- **A gate and a sandbox.** New code is checked statically[^t3] before it runs. Every run happens in an isolated process[^t4] with time and memory limits.
- **A journal.** Every call goes into an append-only log[^t5]. From good runs, ilm learns what each action's output normally looks like, so it notices when a replay drifts[^t6].

[^t2]: **decision model**: A small, cheap AI model for quick judgement calls: which action fits, what its inputs are, and whether the result looks right.

[^t3]: **checked statically**: Read and checked as code before it runs, for example for forbidden calls or wrong types.

[^t4]: **isolated process**: A sandbox. It is a separate process that cannot touch the real files, and it is stopped if it runs too long or uses too much memory.

[^t5]: **append-only log**: A record that is only added to and never edited, so the full history can be trusted and replayed.

[^t6]: **drifts**: When an action's output stops looking like its usual output. This means the data or the world has changed.

## Control tasks: driving and parkour

Actions are not only for file and data work. Anything with a programmatic interface can be driven by them. I use two simulated control tasks in ilm Studio. In both, low-level control (steering and speed, or joint motion) is plain code. The actions encode manoeuvres, and the decision model picks between them at run time. When no action matches a situation, the run pauses at a safe point and ==the large model writes one==. After that, the situation is ==handled without it==.

![A blue car drives through a town course in ilm Studio, slowing for a school zone while an ilm action sets its speed.](https://quadropic.com/blog/ilm-start/self-driving.mp4 "**Driving.** A car on a city route. Learned actions handle stop signs, school zones, potholes, emergency vehicles and red lights.")

![A humanoid robot crosses a parkour course in ilm Studio, jumping through a window and over walls using learned moves.](https://quadropic.com/blog/ilm-start/robot-parkour.mp4 "**Parkour.** A simulated humanoid. Each move, such as ducking, vaulting or climbing, is learned once and reused on new courses.")

Clips from the [ilm demo video](https://www.youtube.com/watch?v=ZIDut_l0uV8).

I ran the same course, Course 7 with eight obstacles, two ways and counted the tokens for each obstacle. **Without ilm**, the agent (Claude Opus 5.5) used the same parkour tools and worked out every obstacle itself. **With ilm**, the moves it had ==already learned== ran with no large model. Both runs cleared all eight obstacles without a fall.

![Line chart of cumulative tokens over an 8-obstacle parkour course. Without ilm the total reaches 551k; with ilm it reaches 12.6k.](../media/ilm-start/figure-02.svg "**Figure 2.** Running total of tokens across the same course. Without ilm, this counts every token the large model processed, including context it read again. With ilm, the only tokens are the decision model's one pick per obstacle. The moves were taught once beforehand, and that teaching is not counted here.")

Across the eight obstacles, that is **551k tokens and $0.46** without ilm, and ==12.6k tokens and under a tenth of a cent== with ilm. Without ilm, the cost also depends on the obstacle: the moving platform and the climb took five calls each. With ilm, ==every obstacle costs the same single pick==.

## A worked example: how the robot learned to jump

To teach the jump, the large model writes one short script. It runs up to the gap, tries every push strength from 0.3 to 0.8 on copies of the world, lets the decision model pick one that lands safely, then does it for real and checks the robot is on its feet.

![Six trial jumps over a gap from the same take-off point. The two weakest fall into the gap, three land on the far side, and the strongest lands far beyond. The middle landing is picked.](../media/ilm-start/figure-03.svg "**Figure 3.** Six pushes tried on copies of the world (illustrative). Pushes that fall in are dropped, and the decision model picks from the rest.")

Once the script works, it is saved as the action `parkour.jump`, with its numbers turned into parameters so it fits any gap. From then on, ==every gap is a replay with no large model==.

```python
@action
def jump(speed_mps: float = 4.5, angle_deg: float = 30.0,
         strengths: list = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) -> dict:
    """Use when a gap is next."""
    gap = tools.parkour.next_obstacles(count=1)["obstacles"][0]
    tries = tools.parkour.preview(variants=[steps(s) for s in strengths])
    # keep only the pushes that land
    landed = {s: t for s, t in zip(strengths, tries) if t["ok"]}
    if not landed:                     # nothing works: stop safely and ask
        ilm.escalate("no push clears this gap", gap=gap)
    question = "Which push lands past the gap with a comfortable margin?"
    s = ilm.decision.pick(question, options=landed, gap=gap, frame=camera())
    out = tools.parkour.do(steps=steps(s))
    ilm.ensure(out["ok"] and not out["fallen"], "landed past the gap on its feet")
```

**Listing 1.** The saved action `parkour.jump`, simplified to be easy to read. A real action is often longer, with more checks, options, retries and hand-offs. It has the same shape: look, try, pick, do, check.

## Composing new answers from old pieces

Replay only helps when the same *kind* of job comes back. A job like "filter this file, then keep the top 10 rows" is new as a whole, even if ilm already has a filter action and a top-N action. Today, that job goes back to the large model. The goal is for ilm to ==build the answer from the parts it has==.

Two facts make this possible. Both come from actions being plain, deterministic[^t7] code: an action *a* with inputs *θ* maps a state *s* to exactly one next state.

[^t7]: **deterministic**: Always gives the same output for the same input, with no randomness.

$$ *T*(*s*, *a*, *θ*) = *s*′ $$

**Checking is exact.** Any candidate plan can be run on a scratch copy of the folder in about a tenth of a second per step, so no guess has to be trusted. The planner only has to *rank* candidates well. It does not have to be right the first time.

**Training data is free.** Every run (*s*, *a*, *s*′) is a true example, and none of them need labelling.

The hard part is search. With *N* actions and plans of length *k*, there are *N*<sup>*k*</sup> possible plans. With 10<sup>6</sup> actions and four steps, that is 10<sup>24</sup>. Three numbers drive the cost: the cost of one pick, the number of choices per step, and the plan length. The composer has one idea for each.

![A large wide and deep search triangle next to a small narrow and shallow one.](../media/ilm-start/figure-04.svg "**Figure 4.** Search as a triangle. Width is the number of choices per step, and height is the plan length. The design shrinks both and makes each single choice cheap. Not to scale.")

![Pipeline: task and state, address tree, contracts, effect model, sandbox run, then a verified plan. Verified plans feed back as training data and new actions.](../media/ilm-start/figure-05.svg "**Figure 5.** The composer at a glance. Each blue stage cuts the number of candidates. The green stage proves the survivors by running them. Everything it proves feeds back as training data and new actions.")

### Addresses: a pick that doesn't grow with the library

Comparing a task with every action one by one is slow when there are many actions. Instead, every action gets a three-digit address, with each digit from 0 to 254, like a floor, aisle and shelf. That gives 255<sup>3</sup>, about 16 million slots.

![A tree with three levels. Three picks lead from the top to one action.](../media/ilm-start/figure-06.svg "**Figure 6.** Three small picks lead from the top of the tree to one action.")

The digits come from the action's embedding[^t8] through **residual quantization[^t9]**. The first digit is the nearest of 255 coarse centres. The second is the nearest centre to what is left over, and so on.

[^t8]: **embedding**: A list of numbers that captures what something means, so similar things get similar numbers.

[^t9]: **residual quantization**: Describe a vector by its nearest centre, then describe the leftover the same way, and repeat. A few small numbers end up naming it.

![An action's embedding is assigned to the nearest large centre, then the leftover is assigned to the nearest small centre.](../media/ilm-start/figure-07.svg "**Figure 7.** Each digit names the centre closest to what the earlier digits left unexplained.")

The library becomes a 255 × 255 × 255 cube of small buckets, stored as three bytes per action. A pick is three choices of 255:

$$ *p*(*a* | *s*, *g*) = *p*(*c*<sub>1</sub> | *s*, *g*) · *p*(*c*<sub>2</sub> | *c*<sub>1</sub>, *s*, *g*) · *p*(*c*<sub>3</sub> | *c*<sub>1</sub>, *c*<sub>2</sub>, *s*, *g*) $$

![Left: a cube with 255 cells along each of three axes; one action is one cell. Right: the address table with three small integers per action, and three score lists of length 255 whose chosen entries are multiplied.](../media/ilm-start/figure-08.svg "**Figure 8.** The library as a cube (left), stored as a table of three small integers per action (top right), and picked with three lists of 255 scores (bottom right).")

That is ==765 scores per pick at any library size==. A new action gets an address without retraining.

**Toy example.** With 2-number embeddings and 3 centres per level, an action at (3.6, 1.2) is nearest to the centre (4, 0), so its first digit is 1. Repeating this on the leftover gives the address (1, 2, 0), which rebuilds to (3.5, 1.0).

![A 2D plot with three centres at (0,4), (4,0) and (-4,0), and the action at (3.6, 1.2). The centre at (4,0) is nearest.](../media/ilm-start/figure-09.svg "**Figure 9.** Digit 1 of the toy example: the nearest centre wins.")

**Robustness.** A wrong turn near the top would lose an action, so there are four safeguards. Each cell is a bucket compared exactly. An action can have up to three addresses (from its text, its behaviour and the tasks it solved). A plain nearest-neighbour scan[^t10] runs alongside. Only a bucket that is too full gets split.

[^t10]: **nearest-neighbour scan**: Compare the task with every action directly and take the closest ones. It is slower, but it never takes a wrong turn.

**Adding an action** needs no retraining and changes no other address:

![Flow for adding an action: embed its text, and run it on samples to embed its behaviour. Each vector gets three digits. The action is added to those buckets and to the flat index. If a bucket is over the limit, only that bucket is split.](../media/ilm-start/figure-10.svg "**Figure 10.** Adding an action: embed it, give each vector three digits, and add it to those buckets.")

### Contracts: only pieces that fit

Each action needs something and produces something. ilm learns both from the action's own runs, for example "reads a CSV file, writes a JSON file". Two steps can be chained only if what the first produces fits what the second needs:

$$ post(*a*<sub>*t*</sub>) ⇒ pre(*a*<sub>*t*+1</sub>) $$

![Three actions that fit together, and one pair that does not fit.](../media/ilm-start/figure-11.svg "**Figure 11.** Steps are joined only where the output of one fits the input of the next.")

This makes ==most wrong plans impossible== before any model is asked. It also turns wiring[^t11] (which output feeds which input) into simple matching. Types are learned on a small ladder (a CSV path is a path, and a path is text). They only get narrower once several runs agree, so one odd run can't mislead the planner.

[^t11]: **wiring**: Deciding which step's output goes into which input of the next step.

### Guess first, then check for real

Running every candidate is cheap but not free. So a small **effect model[^t12]** learns to predict what an action will do to the current state, in the style of JEPA[^t13]. It predicts a compact summary of the next state, not every byte of it. The composer imagines about 32 candidates this way, ranks them by how close their predicted result is to the goal, and ==runs only the best few== in the sandbox.

[^t12]: **effect model**: A small model that predicts how an action will change the current state, before it runs.

[^t13]: **JEPA**: Joint-Embedding Predictive Architecture. It predicts a compact summary of what comes next instead of every detail.

![The state before and after an action are encoded. A predictor guesses the after-vector from the before-vector and the action. A second head guesses the action from both vectors.](../media/ilm-start/figure-12.svg "**Figure 12.** The effect model. Top: guess the after-state from the before-state and the action. Bottom: the real after-state, from running it. A second head has to name the action from the two states, which stops the model from ignoring the action.")

There is a trap. An action usually changes a small part of a large state, so "nothing changes" is almost always a good prediction. A model trained only to predict the next state learns to ignore the action. An **inverse loss[^t14]** prevents this: from the states before and after, a second head has to say which action ran.

[^t14]: **inverse loss**: A training signal that makes the model name which action ran from the before and after states, so it cannot ignore the action.

$$ *L* = ‖ *P*(*z*, *a*) − *z*′ ‖<sup>2</sup>  − *α* log *q*(*a* | *z*, *z*′) $$

Rollouts[^t15] are limited to one or two steps. The real state is read again after every step that actually runs, because latent world models[^t16] are only known to rank actions reliably over short horizons.

[^t15]: **Rollouts**: Chaining predictions several steps ahead without running anything.

[^t16]: **latent world models**: Models that simulate the world in a compressed form, to plan ahead without running anything.

### Dreams: learning with no teacher

Because actions are code, ilm can practise on its own. It samples random chains of actions that fit together, runs them in a scratch folder and records where they end up.

![A random chain of three actions from state s0 to s3. The end state s3 is relabelled as the goal.](../media/ilm-start/figure-13.svg "**Figure 13.** A dream: run a random valid chain, then treat wherever it ended as the goal. The chain is a correct plan for that goal by construction.")

The trick is hindsight[^t17]. Whatever state a chain reached, ==the chain is a correct plan for reaching it==. Every random run becomes a labelled example for the effect model and the picker. Real tasks still count for more than dreams, because dreams come from a different distribution than what users actually ask for.

[^t17]: **hindsight**: Relabelling a run after the fact, so wherever it ended becomes the goal it was “trying” to reach.

### Compression: keeping plans short

If the same chain of actions keeps appearing in solved plans with the same wiring, it is merged into one new action. This is the BPE[^t18] idea from tokenizers, applied to plans: common pairs become one token.

[^t18]: **BPE**: Byte-pair encoding. Tokenizers build their vocabulary with it, by repeatedly merging the most common pair of symbols into one.

![Three plans that all contain the pair B C. After merging, the pair is one block and the plans are shorter.](../media/ilm-start/figure-14.svg "**Figure 14.** Compression on a toy corpus. Each row is a solved plan and each letter is an action. The pair that keeps appearing becomes one action, and every plan that used it gets shorter.")

Each merge adds one choice to the library but removes steps from every plan that used it, and plan length is what makes search explode. Merges favour what recent jobs use, not only what was common long ago. A merge is committed only if every past plan that used the chain, rewritten to call the new action, ==reproduces its recorded run exactly==. If a merged action ever fails, it is split back into its parts, and only the broken part is planned again.

### Try cheap first

For each job, ilm climbs a ladder and ==stops at the first rung that works==:

![Five steps from cheap to costly: replay, first guess, wider search, repair, ask the big AI.](../media/ilm-start/figure-15.svg "**Figure 15.** The ladder each job climbs, from cheap and instant to slow and costly.")

1. **Replay:** a saved action already fits the job.
2. **First guess:** the picker's best plan, checked in the sandbox.
3. **Wider search:** a best-first search[^t19] over about 32 candidates per step.
4. **Repair:** split a failing merged action, or write a small adapter[^t20] between two actions that almost fit.
5. **Ask the big AI:** the large model writes a new action, which is saved, so that kind of job won't need it again.

[^t19]: **best-first search**: A search that always expands the most promising partial plan next.

[^t20]: **adapter**: A small piece of glue code that converts one action's output into the form the next action needs.

Because checking is exact, more tries give real accuracy. If each sampled plan is right with probability *p*, running *R* of them succeeds with probability

$$ 1 − (1 − *p*)<sup>*R*</sup> $$

![Curve of success probability against number of plans run, for a 10 percent chance per plan. It rises fast then flattens, reaching 0.958 at 30 plans.](../media/ilm-start/figure-16.svg "**Figure 16.** Why more tries help when checking is exact: the formula above with p = 0.1. Real tries are correlated, so a real curve sits lower.")

A plan is accepted only when every step feeds the final answer and the result passes the same review as any other job. An accepted plan is ==compiled into one ordinary action==, so the next job of its kind is a plain replay at the cheapest rung.

### A small local model as the brain

A language model of about 1.7 billion parameters (LFM3-1.7B) runs locally and takes over jobs that would otherwise need the large model:

- **Proposing plans.** Its output is constrained[^t21] to the names of actions that exist and can run, so ==it can't invent one==. It is also trained with the action addresses as new tokens[^t22], learning from the task-and-plan pairs ilm saves from every solved job. It writes a whole plan as a short string of codes.
- **Writing glue.** When two actions almost fit, it writes many small adapters. Each one is gated and tested, and only one that passes is kept.
- **Learning from search.** Search with exact checking finds better plans than the model finds alone. The model can then be trained on those plans, which gives a loop that improves itself with no human labels.

[^t21]: **constrained**: The model can only produce names from a fixed list. This is enforced while it generates, not checked afterwards.

[^t22]: **tokens**: The units a language model reads and writes, roughly pieces of words.

## Why it could matter

- Agents get cheaper and faster with use, because solved work turns into code.
- Picking an action is designed to cost the same no matter how many actions there are.
- Every plan is proven by running it, not trusted because a model said so.
- Plans get shorter over time as common chains merge.
- Most of it runs on a laptop.

## Implications for coding

Code may be the best fit for ilm. It is deterministic, it is cheap to check, and a scratch checkout is already a sandbox. Coding agents also spend most of their tokens re-reading code and re-solving changes they have made before.

Each part of ilm maps onto a codebase:

- **State** is the repository and its test results.
- **The effect model's summary** covers its modules, its symbols and which tests pass.
- **Actions** are changes that keep coming back: rename a symbol everywhere, add a field to an API and its tests, or bump a dependency and fix its callers.
- **Contracts** are types and tests, like "needs a function with this signature, makes a passing test".
- **Checking** means compiling, type-checking and running the tests on a scratch copy.
- **Compression** merges common chains, like "add endpoint, add handler, add test", into one action.

The first time a team makes a kind of change, a large model writes it. After that, ==the same kind of change is a replay==, checked by the project's own tests. The cost per change falls as the codebase's library grows, the same shape as Figure 2.

There are limits. Tests are not a complete spec, so an action can pass every test and still be wrong, and people still need to review changes. Codebases change every day, so actions drift faster than in the file tasks. Changes with outside effects, like deploys or migrations on a real database, can't be practised and learn only from real runs.

The same idea carries to other surfaces with a programmatic interface, like spreadsheets, browsers and design tools. Wherever a result can be checked by running it, solved work can turn into actions.

## Disadvantages

- **Some actions can't be practised.** Actions with outside effects, like sending an email, can't be run at random, so they learn only from real runs.
- **Contracts are weak for new actions.** An action with only a few runs gives little evidence about what it needs and makes.
- **Actions belong to their environment.** A library is learned against one set of tools, so it has to be adjusted for each environment. If a tool changes (it is renamed, takes new inputs or returns something different), the actions that call it break. ilm keeps a separate library per environment and notices when results drift, but a broken action still has to be fixed or taught again.

## What's next

What I'm working on next:

- **Train the picker** on solved jobs and practice runs, so the address tree alone finds the right action at any library size.
- **Repair actions when tools change:** find the call that broke and rewrite only that part, checked against past runs.
- **Carry experience across environments:** when ilm meets a new environment or a different set of tools, build its actions on the fly from what it learned elsewhere, instead of starting from an empty library.

## Future implications

So far, the effect model's **hidden state[^t23]** is a helper. It gives a cheap guess that decides which plans are worth running. I think it can become much more than that. This section is where I think a stronger hidden state leads. It is a direction, not a result yet.

[^t23]: **hidden state**: The compact summary *z* that the effect model keeps of the current state. The model reasons over it instead of the raw files.

Today the summary only has to be good enough to rank about 32 candidates one or two steps ahead. A stronger one would hold more of what matters in a state: which files exist, what is in them and how they relate. If it gets there, three things change.

**Longer imagined plans.** If predictions stay accurate for more steps, the composer can imagine a whole plan before running any of it. The sandbox then confirms a plan instead of searching for one. Short horizons are a known limit of latent world models today, so this is the part that needs the most work.

**Retrieval by effect, not by name.** Addresses find actions by what they *are*: their text, their behaviour and the jobs they solved. A strong hidden state lets ilm ask a different question: ==which action moves this state closest to the goal?==

$$ *a*<sup>⋆</sup> = arg min<sub>*a*</sub> ‖ *P*(*z*, *a*) − *z*<sub>goal</sub> ‖ $$

This is what I mean by **creative retrieval**: finding an action that was built for another job but does what this one needs. An action written to "remove duplicate customer emails" may be exactly what "drop repeated sensor readings" needs. The names share nothing, but the effects are the same. Retrieval by name misses it. Retrieval by effect finds it.

**Analogies between jobs.** In a well-shaped hidden state, the change an action makes becomes a direction, *z*′ − *z*. Jobs that need similar changes point in similar directions, even in different domains. ilm can then chain pieces in ways nobody wrote down, ==because their effects add up to the goal==.

**On code.** A stronger hidden state would help coding in two ways. The effect model could guess which tests a change will fail before the suite runs, so only the promising edits get a full run. And a fix written for one service could be found for a bug in another, because the two changes have the same effect even though the code looks different.

The safety net stays the same. Every plan is still run before it is trusted, so a wild guess costs one sandbox run, not a wrong answer. A stronger hidden state does not replace the ladder. It makes the cheap rungs (first guess and wider search) succeed more often, so fewer jobs reach the large model.

## References

1. [The Planning Limits of Latent World Models](https://arxiv.org/abs/2609.39235): short horizons
2. [Keeping JEPA World Models Plannable When Little of the Frame Moves](https://arxiv.org/abs/2610.03137): the inverse loss
3. [ToolWeaver](https://arxiv.org/html/2601.21947): hierarchical codes for tools
4. [PRISE](https://arxiv.org/html/2402.10450v3): BPE over action sequences
5. [Prospective Compression in Human Abstraction Learning](https://arxiv.org/pdf/2605.09985)
6. [Hindsight Supervised Learning](https://www.alphaxiv.org/abs/2607.04235.md): relabelling dreams
7. [Searching Latent Program Spaces](https://arxiv.org/html/2411.08706v3): search at test time
8. [LFM3-1.7B](https://huggingface.co/LiquidAI/LFM3-1.7B)
