# Socratic Tutor: evidence for five proposed changes

Research supports some teaching practices, not the claim that these changes improve on [Jane Street’s original](https://github.com/janestreet/agent_skills/blob/7c6715c29548a3b39d4a9545c698ee4fd17a7213/socratic-tutor/SKILL.md). The original already uses several of the best-supported practices. This is a targeted review of experiments and meta-analyses, not a head-to-head test of the skills.

## D1. Start with one revealing problem, then adapt

The original delays teaching until after 3–5 diagnostic questions. Two decisions matter here: whether to adapt as the learner works and how much to assess before teaching.

In a [randomised SQL tutoring experiment](https://www.cs.cmu.edu/~bmclaren/pubs/NajarMitrovicMcLaren-LearningWithITSAndWorkedExamples-UMUAI2016.pdf), 48 undergraduates took a [ten-question pretest](https://www.cs.cmu.edu/~bmclaren/pubs/NajarMitrovicMcLaren-AdaptiveSupportVsAlternatingWETutors-UMAP2014.pdf). Among the 46 who completed the posttest, students whose next task depended on the help they needed scored 85.7% on average, compared with 77.8% for a fixed sequence of examples and problems.

In [Kalyuga & Sweller’s algebra experiment (2005)](https://link.springer.com/article/10.1007/BF02504800), learners gained more knowledge when brief tests and measures of cognitive load guided instruction than when they received the same lessons chosen for another learner. But adapting help during a problem may not be enough. In a [randomized physics tutoring study](https://link.springer.com/chapter/10.1007/978-3-319-07221-0_29), learners gained more when the tutor also [matched problems to their initial knowledge level](https://link.springer.com/article/10.1186/s40561-016-0025-3).

Two studies compared updating an initial assessment with keeping it fixed. In [Albacete et al.’s randomised physics pilot, sections 3.1–3.5](https://files.eric.ed.gov/fulltext/ED600980.pdf), both tutors used a pretest. One updated its estimates during dialogue. The other kept the estimates fixed but still responded to errors. Among 73 students, the updating group spent less active time in the tutor (51.3 vs. 71.5 minutes, p < .001). The difference in learning gains was not statistically significant (8.7 vs. 11.2 percentage points, p = .22).

In [Demirören’s thesis experiment with 38 undergraduates](https://avesis.ankara.edu.tr/yonetilen-tez/b12d44ea-7941-4c09-85c7-c3fd162965e9/basarim-olcutlu-uyarlanabilir-ogrenmenin-etkililiginin-ve-verimliliginin-degerlendirilmesi), adapting at chapter boundaries rather than only at the start showed no significant difference in achievement or completion time.

These studies support adapting tasks and help in some settings. None tested whether starting with one relevant problem works better than a separate diagnostic of three to five questions.

## D2. Track why the learner was wrong and challenge the underlying belief

The original already probes contradictions and saves misconception notes. In a preregistered experiment with 375 participants, [Corbett & Tangen](https://doi.org/10.1016/j.chb.2025.108828) found that personalized AI dialogue reduced belief in a specific psychology misconception more than a textbook correction did at 10 days. At two months the difference was no longer statistically significant ([authors’ manuscript, Table 2 and follow-up contrasts](https://arxiv.org/pdf/2506.09292)). The researchers measured beliefs before the dialogue. They did not test whether a tutor can infer the cause of a wrong answer.

In two randomized algebra studies, [Selent & Heffernan (2015)](https://d-miller.github.io/DRK12/topic1/8362.pdf) found no significant benefit from messages matched to predicted errors on completion or next-problem performance.

## D3. Probe → counterexample → hint → direct explanation

The original narrows the question and waits for 2–3 misses before explaining, unless asked. In [Razzaq & Heffernan’s randomized crossover study (2010)](https://web.cs.wpi.edu/~nth/pubs_and_grants/papers/2010/ITS/Razzaq%20Hints%20Is%20It%20Better%20to%20Give%20or%20Wait.pdf), eighth graders gained more on an immediate algebra retest with hints on request than after every error. This cautions against automatic hints. It establishes neither the proposed order nor when to explain.

## D4. Replace levels 0–5 and percentages with explain, apply, transfer, defend

The original already requires independent checks and asks for new applications and defenses. The proposal makes unaided success on unfamiliar problems mandatory. In a [randomized high-school math trial](https://pmc.ncbi.nlm.nih.gov/articles/PMC12232635/), students using a basic GPT-4 chat tutor scored 48% higher on practice but 17% lower on a subsequent unaided exam than controls. A tutor with safeguards improved practice scores without a statistically significant exam advantage over controls. The exam used similar problems, so this distinguishes assisted performance from independent learning, not transfer to unfamiliar tasks.

Meta-analyses support [prompting learners to explain their reasoning](https://doi.org/10.1007/s10648-018-9434-x) and [practicing recall to apply knowledge in new settings](https://rickardlab.ucsd.edu/pdf/PR_2018.pdf). The latter found an average advantage over reexposure across 122 experiments, with substantial variation by task. [Van Eersel et al. (2016)](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2016.01977/full) found that recall practice with feedback beat rereading on cross-domain questions a week later. The advantage shrank when rereaders also saw key facts. Transfer was an outcome, not a test of the rubric, display or mastery threshold.

## D5. Separate course, targeted practice and quick quiz

The original routes all three requests into one course flow. In [Roediger & Karpicke (2006, Experiment 1)](https://learninglab.psych.purdue.edu/downloads/2006/2006_Roediger_Karpicke_PsychSci.pdf), undergraduates recalled more prose after a week following a free-recall quiz than after restudy (56% vs. 42%); restudy won at five minutes. That supports quizzing for retention. Separate entry modes remain a usability choice.
