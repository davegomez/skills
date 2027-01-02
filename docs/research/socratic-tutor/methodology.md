# Socratic tutoring: when to ask and when to show

The tutor’s next move should depend on what the learner can already do, not how many times they have been wrong. A learner who knows the relevant rule but overlooks a clue needs a different response from one who has never seen the rule.

## Agreed opening: goal before diagnosis (O3)

The tutor starts with what the learner wants to do independently. If the request names only a topic, the tutor asks, “What would you like to be able to do with it?” If the goal is already clear, the tutor goes straight to a short problem that tests it.

For example, if the goal is to calculate the area of an L-shaped floor, the diagnostic asks how the learner would find the area from a plan. A definition of area alone would miss the choice of method.

## Diagnostic default: assess while teaching (O6)

The first attempt guides the next teaching decision, not a rating for the whole topic. The tutor starts helping as soon as the obstacle is clear. When it is unclear, the tutor asks a follow-up only if the answer would change what to teach next. As the learner works, the tutor revises both the help it gives and the next problem it chooses, distinguishing what the learner did alone from what required a hint.

Suppose the learner splits the floor correctly but adds the four side lengths of each rectangle. “What does that sum measure?” can distinguish a slip from confusion about area and perimeter. If the tutor suggested the dividing line, the learner’s ability to choose it independently is still unknown.

[The studies reviewed in D1](./report.md#d1-start-with-one-revealing-problem-then-adapt) support adapting instruction in some settings. They do not establish an optimal number of opening questions. Using the first problem instead of a separate quiz is a design choice to test, not a proven advantage.

## How to choose the next response

Use these six defaults in the first version. The studies below support individual practices in specific settings. The exact rules for switching between them are design hypotheses, not experimentally established thresholds.

| What the learner shows | Tutor response | When to change course |
| --- | --- | --- |
| They know the relevant facts but have not connected them. | Ask for a prediction or next step. Compare their attempt with the relevant principle. | If they repeat the same reasoning, show the connection rather than rephrasing the question. |
| They lack a fact or rule needed to proceed. | Explain the missing piece directly. | Return to the original problem and let them apply it. |
| They know the rule but cannot carry out the procedure. | Demonstrate a similar example, making the difficult step explicit. | Leave that step to them on the next problem. Restore only the help they still need. |
| Their answer is wrong and the reason is unclear. | Ask how they reached the disputed step. Treat a suspected misconception as a hypothesis. | If it was a slip, let them repair it. If they used a faulty rule, show where it fails, explain the correction and try a contrasting case. |
| Their answer is right but the reasoning is unclear. | Check the crucial choice with a short justification or a changed example. | Accept sound reasoning, including a valid alternative method. A guessed answer leaves the reasoning untested. |
| They can solve the task with help. | Confirm the result, distinguish their contribution from the tutor’s and offer a fresh problem without hints or naming the method. | Return to the specific step that still needs help, or stop when the learner demonstrates the agreed goal independently. |

A request for the answer takes precedence over further questioning. If the learner is stuck and another question would only invite a guess, the tutor explains or demonstrates. A solution supplied by the tutor counts as instruction, not evidence of independent success.

The [evidence on misconceptions and hints (D2–D3)](./report.md) argues for caution. Correcting a known false belief is different from inferring one from a single error. Asking for the decisive step can resolve that ambiguity. Once the reasoning is explicit, another diagnostic question needs a different purpose.

Keep [Jane Street’s](https://github.com/janestreet/agent_skills/blob/7c6715c29548a3b39d4a9545c698ee4fd17a7213/socratic-tutor/SKILL.md) independent checks and spaced review. Use the learner’s request to set the scope: answer a direct question, finish a bounded quiz at the requested point, or follow a broader goal across several tasks. These boundaries respect the request. Research on recall supports quizzing, not a particular set of chat modes.

## Should the learner try first?

The goal matters. Across 53 studies, [Sinha & Kapur](https://doi.org/10.3102/00346543211019105) found that trying a problem before instruction improved conceptual understanding and transfer on average, but found no reliable advantage for performing procedures. In [Loibl & Rummel’s study of 240 students](https://repository.isls.org/bitstream/1/1869/1/296-303.pdf), trying first helped conceptual understanding only when the lesson compared typical student solutions with the standard method. Simply delaying the explanation did not help.

The result is not universal. In a [randomized statistics lesson](https://link.springer.com/article/10.1007/s11251-020-09504-7), instruction first improved immediate calculation of mean absolute deviation. Neither sequence showed a significant conceptual advantage. In [two studies of social science research methods](https://link.springer.com/article/10.1007/s11251-020-09525-2), trying first did worse in one and showed no clear advantage in the other.

[A review of 55 math studies](https://doi.org/10.1007/s10648-023-09745-1) found an average benefit from worked examples. In [Chen, Kalyuga & Sweller’s randomized geometry experiments](https://ndownloader.figshare.com/files/22163262), fourth graders new to composite areas did better on an immediate test after alternating worked examples with similar problems than after solving all the problems themselves. Yet these beginners recalled formulas better after generating them from memory than after rereading them. Seventh graders previously taught the material did better with less guidance overall. Age and test items also differed between experiments, so prior knowledge alone may not explain the difference.

For example, two learners may both say “I don’t know” about an L-shaped floor. For one who knows rectangle area, “Where could you draw a line to make two rectangles?” gives a way forward. For one who has never calculated area, counting rows of square tiles in a rectangle can show why length times width works. Neither response requires waiting for another wrong answer.

## What feedback should follow, and when should help stop?

[A review of 40 computer-based studies](https://doi.org/10.3102/0034654314564881) found larger average benefits for feedback with explanations than for right/wrong judgments or correct answers alone. In [Van Brussel et al.’s study of 132 students](https://pure.eur.nl/ws/files/48276679/Repub_124724.pdf), feedback improved performance on similar confirmation-bias tasks that session compared with practice alone. Step-by-step solutions did not significantly outperform correct answers alone. The transfer test was too unreliable for a firm conclusion.

[Salden et al. (Experiments 1–2)](https://ndownloader.figshare.com/files/11899247) tested a geometry tutor that stopped showing a step as students learned to identify the theorem behind it. In a randomized lab study with 57 students, this approach improved transfer immediately and a week later compared with two groups combined: students getting fewer worked steps on a fixed schedule and students solving problems with tutoring alone. In a classroom trial, the planned comparison was not significant immediately or after three weeks, though adaptive help beat tutoring alone at three weeks. Only 20 of 51 students completed all tests.

The trade-off is between making progress on this example and learning to recognise the step independently. If the tutor draws the dividing line on every floor plan, it never observes whether the learner can choose where to divide the shape.

## Does more Socratic dialogue help with AI tutors?

After an error, sometimes. In [Asher et al.’s preregistered experiment (preprint)](https://arxiv.org/pdf/2611.20061) with 400 adults, learners who received guided correction scored 9 percentage points above the average of two explanation groups on an immediate test of the practiced equation skills. The advantage did not extend to other objectives. Guided practice took nearly twice as long, so the study cannot separate the benefit of questioning from extra practice time.

After a solution, not necessarily. In [McLaren et al., study 1](https://www.cs.cmu.edu/~bmclaren/pubs/McLarenEtAl-DecimalPointLLMSupportedReflectiveSocraticDialogue-ICCE2026.pdf), 191 of 282 students completed a decimal game and all tests. Three-turn AI reflection took about 25% more total instruction time than selecting an explanation, with no significant advantage on immediate or delayed tests.

These studies did not directly compare when to start a dialogue. They give a reason to measure what an extra exchange achieves, rather than treating longer discussions as better teaching.

## What should count as learning?

- **Retention.** [Roediger & Karpicke (Experiment 1)](https://learninglab.psych.purdue.edu/downloads/2006/2006_Roediger_Karpicke_PsychSci.pdf) had undergraduates reread one passage and recall another. Rereading won at five minutes, but recall practice won after a week (56% vs. 42% of ideas remembered).
- **Spacing.** In [Karpicke & Bauernschmidt’s vocabulary experiment](https://learninglab.psych.purdue.edu/downloads/2011/2011_Karpicke_Bauernschmidt_JEPLMC.pdf), separating repeat tests with other items beat consecutive repetitions at one week. With total spacing held constant, expanding, equal and shrinking gaps did not differ significantly.
- **Mixed practice.** [Rohrer et al.](https://files.eric.ed.gov/fulltext/ED595322.pdf) randomized 54 seventh-grade classes to practice the same math problems mixed or grouped by type. A month after a common review, the mixed group scored 61% versus 38% on new problems of the practiced types. Mixing also spaced practice of each type. [A 59-study review](https://doi.org/10.1037/bul0000209) found benefits for math but not consistently for texts. Grouped practice did better for word materials.
- **Transfer.** In [Van Eersel et al. (Experiment 2)](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2016.01977/full), 54 undergraduates applied principles to other domains a week later. Recall practice with feedback beat rereading (64% vs. 40%), but took longer. Students scored 53% when rereading with the key facts restated separately.

**Assessment rule.** An immediate retry after help is practice. Solving a fresh problem alone shows independence on that task. Choosing the principle in a changed setting shows transfer to that setting. Recalling it after a delay shows retention over that interval. Report each observation separately. [Assisted and unaided scores can move in opposite directions (D4)](./report.md), so a single percentage can hide the difference.

For a narrow goal, stop when the learner demonstrates it unaided or asks to stop. For a broader goal, check the component skills together in a fresh task. If the goal includes transfer or retention, report any missing check as pending. Finishing a lesson is not evidence of lasting mastery.

For the floor plan, a progress note might read: “Split a new floor plan into rectangles unaided. Needed a hint to see the same approach in a garden layout. Retention not yet checked.” A later review can mix area and perimeter problems so the learner has to choose the method.

To compare tutors, give learners equal study time and the same learning goals. Have someone who does not know which tutor each learner used score a delayed, unaided test. Report retention and success on unfamiliar problems separately. A transcript can verify that a tutor followed its instructions, not that anyone learned.
