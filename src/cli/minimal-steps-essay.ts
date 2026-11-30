/**
 * Journal essay "Where Did the Last Student Go?"
 * (最后一名哪里去了？), 2026-11-30.
 * Editorial argument, not TutorBench benchmark evidence. The Chinese is the original; the English is a
 * parallel translation with the same paragraphs, so the two languages line up one to one.
 * **…** marks emphasis; [n] (English) and 〔资料n〕 (Chinese) cite source n; [text](slug) links another
 * Journal essay, [text](slug#n) its section n.
 * Rendered by website/prototypes/spectrum/tools/build-journal.mjs; metadata in src/cli/blog-series.ts.
 */
export const MINIMAL_STEPS_ESSAY = {
  "slug": "minimal-cognitive-steps",
  "published": "2026-11-30",
  "en": {
    "title": "Where Did the Last Student Go?",
    "dek": "If we accept that human cognition and a human lifetime are both limited, what can education still do for a person?",
    "description": "If we could find where a learner’s understanding starts and build up from there step by step, could knowledge that once seemed out of reach become reachable? Drawing on core systems of number, cognitive load theory, learning spaces and mastery learning, the essay sets out minimal cognitive steps as a working concept, tests teaching against the learners who find it hardest, and separates what is reachable in principle from what is reachable in a finite life.",
    "boundary": "This is an opinion essay, not a TutorBench result. “Minimal cognitive unit” and “minimal cognitive step” are the author’s working concepts, not established scientific theory. The research cited points to related lines of work; it does not show that anyone can learn anything, and it is not evidence for the effectiveness of any teaching method or product.",
    "intro": [
      "If we could find the smallest point from which a person can begin to understand something, and build their understanding up from there step by step, could they come to learn knowledge they once could not understand at all, so long as it does not lie beyond what their brain can do?",
      "I don’t believe everyone can become Einstein, or that every learning goal can be reached within a single lifetime. What I want to ask is what education can still do for a person once we accept that human cognition and human lifetimes are both limited."
    ],
    "sections": [
      {
        "heading": "The ladder of knowledge and where understanding starts",
        "paragraphs": [
          "Suppose a student does not understand derivatives. We can step back to the instantaneous rate of change, then to the average rate of change and to the idea of a function, until we reach something they already understand.",
          "But can this breaking down go on forever?",
          "I don’t think it can. However finely knowledge is divided, the learner must in the end carry out some basic cognitive activity. A person needs to be able to perceive, distinguish, remember or relate things before they can build more complex understanding on top.",
          "Even understanding that one plus one makes two may involve telling separate objects apart, recognising a change in quantity, and linking quantities to symbols. If a necessary cognitive function is severely impaired and there is no other route that can stand in for it, dividing the mathematics ever more finely may not solve the problem.",
          "Developmental psychology is already studying these basic questions. Feigenson, Dehaene and Spelke (2004) describe two core systems for representing number: one that represents large quantities approximately, and one that tracks small numbers of individual objects precisely. In their account these systems underlie our basic intuitions about number and are the foundation for the more sophisticated numerical concepts only humans develop; on their own, they are not an understanding of exact whole numbers and arithmetic [1].",
          "In The Origin of Concepts (2009), Susan Carey discusses core cognition and conceptual bootstrapping (“Quinian bootstrapping”): how people use the representational resources they already have to build new conceptual systems with greater expressive power [2].",
          "I call this hypothetical starting point a “minimal cognitive unit”, and the smallest effective increment that takes a learner from what they already understand to the next thing they can understand I call, provisionally, a “minimal cognitive step”. Both are working concepts for this essay. They do not mean that some indivisible particle of thought has been discovered, or that science has shown all knowledge can be acquired this way.",
          "Educational psychology has a long-standing version of this idea. Gagné (1968) proposed that a complex intellectual skill can be analysed into a “learning hierarchy” of simpler subordinate skills, and that learning a skill generally depends on having already mastered the skills beneath it [3]. The question behind the minimal cognitive step is how far down such a hierarchy has to go before it reaches something a particular learner can already do."
        ]
      },
      {
        "heading": "How does complex knowledge grow from simple understanding?",
        "paragraphs": [
          "Someone who has mastered functions, trigonometric functions and the rules of differentiation does not need to re-understand every underlying detail of those ideas each time they differentiate a composite function.",
          "Learning may be not only accumulating knowledge but reorganising it. Several concepts already mastered can form a new cognitive chunk, and those chunks in turn become the basis for further learning.",
          "Cognitive load theory holds that how many interacting elements of information a learner must handle at once depends both on the material and on the knowledge the learner already has, and that the right amount of instructional guidance changes as the learner becomes more expert [4].",
          "So the same idea may be a single step for one student and a dozen steps for another. More importantly, understanding complex relationships cannot always be achieved by dividing the separate elements ever more finely. Sometimes the representation has to change: symbols turned into pictures, an abstract relationship turned into something that can be handled directly, or a different line of explanation found.",
          "Falmagne and Doignon’s theory of learning spaces offers a mathematical framework for describing states of knowledge and how they change step by step. In it, the items a learner is ready to learn next, given what they already know, form the “outer fringe” of their current state of knowledge [5]. But reachability in a mathematical model follows from its definitions and axioms; it cannot be taken as proof that a real human brain can master any given piece of knowledge.",
          "The teaching I hope for is not a one-way staircase that everyone must climb in the same order, but a network of knowledge in which a path can be chosen from wherever the learner is now."
        ]
      },
      {
        "heading": "Start with the last student in the class",
        "paragraphs": [
          "If a system of teaching only works for the students in a class who already have a good foundation, those who fall behind have to bear the cost of filling in the prerequisites on their own. New material keeps being built on old material, so a gap in understanding that started small can keep growing.",
          "I would rather start from the students who most need help, and test whether a teaching system can find steps they are able to climb.",
          "Vygotsky (1978) described something close to this as the “zone of proximal development”: the distance between what a learner can do on their own and what they can do with an adult’s guidance or together with more capable peers [6]. The steps worth building lie inside that zone, beyond what the student can yet do alone but within reach with the right help.",
          "Once those steps have been built, students who already have the prerequisites can skip the corresponding parts and go straight on to more advanced learning, instead of the whole class being held to the same pace.",
          "This connects with Bloom’s mastery learning. Bloom (1968) built into instructional design the time a student needs to reach mastery, the quality of instruction and the time allowed for learning, and argued that most students, perhaps more than 90 per cent, can master what they are taught, rather than accepting that under fixed conditions of teaching a share of them will inevitably fail [7].",
          "Still, the student ranked last is not necessarily the weakest in every area. One struggles with language, another with quantitative relationships, another with spatial representation. What we really need to cover is the different kinds of difficulty and the different starting points, not one person’s grades standing in for everyone.",
          "**Test whether education can reach the learners who find it hardest, without holding everyone else to their pace.**",
          "Minimal steps should be the level of detail a teaching system can offer when it is needed, not the grain at which everyone must learn."
        ]
      },
      {
        "heading": "No one has unlimited time to learn",
        "paragraphs": [
          "Even if a piece of knowledge could in principle be understood by someone, it does not follow that it is within their reach in practice.",
          "People live for a limited time. If T is the shortest feasible time needed to master a goal and L is the time a person can devote to learning, then T being no greater than L is one of the necessary conditions for reaching that goal.",
          "That someone never learned something in their whole life is a fact about how their life went. It is not proof that no other way of teaching could have helped them learn it. The difference between the two decides whether we should keep looking for a better way.",
          "If a learning goal would take longer than the rest of a person’s life, then even if it could be reached given unlimited time, it is not reachable within the life that person actually has.",
          "That is why the minimal step is not the optimal step. Breaking everything down to the finest grain can lengthen learning; steps that are too big can make understanding fail. Education has to find, for each person, a path that balances being understandable with being efficient.",
          "If something that used to take ten years to master could be mastered in two, the eight years saved would not just be a measure of educational efficiency. They would be years of a person’s life to spend as they choose."
        ]
      },
      {
        "heading": "Not giving up on a student is not the same as forcing them to learn something",
        "paragraphs": [
          "I accept that there may be real physiological limits to human cognition. When a brain cannot carry out a necessary cognitive process, teaching may have its limits too.",
          "If long, appropriate teaching brings no clear improvement, that can be a reason to reconsider the goal, but on its own it does not prove a physiological limit has been reached. We also have to rule out the quality of teaching, missing prerequisites, health, the sensitivity of the measures and other possible routes. Judging a physiological limit, in particular, calls for independent professional research; it cannot be [inferred by a teacher or an AI from grades alone](arrogance-is-not-what-you-need#3).",
          "Even if a particular learning goal is not worth pursuing for now, that does not mean giving up on the person. They can still [grow and find joy in other areas](why-learn-when-ai-is-smarter#5), and choose again, when circumstances change, a goal they could not reach before.",
          "The education system I want is not one that uses up people’s lives to prove that everyone can learn everything. It is one that widens, as far as it can, what each person can understand and explore for themselves within a limited life.",
          "**Until we have established where a person’s cognitive limits lie, we should not take where they stand now for the furthest they can go in their life.**"
        ]
      }
    ]
  },
  "zh": {
    "title": "最后一名哪里去了？",
    "dek": "在承认人的认知能力和生命时间都有限的前提下，教育还能为一个人做些什么？",
    "description": "如果能找到一个人理解知识的起点，再一步步向上搭建，原本学不会的知识能否变得可以理解？从数量的核心系统、认知负荷理论、学习空间理论和掌握学习出发，讨论“最小认知阶梯”这一工作概念、以最困难的学习者检验教学的可达性，以及有限生命中的现实可达性。",
    "boundary": "本文是观点文章，不是 TutorBench 的评测结果。“最小认知单位”和“最小认知阶梯”是作者提出的工作概念，不是已被证实的科学理论；文中引用的研究说明相关的研究方向，不证明每个人都能学会任何知识，也不构成对任何教学方法或产品效果的实证结论。",
    "intro": [
      "如果我们能够找到一个人理解知识的最小起点，再从这个起点逐步向上构建认识，那么在没有超出其大脑能力边界的情况下，他是否有可能学会原本完全无法理解的知识？",
      "我并不认为每个人都能够成为爱因斯坦，也不认为任何学习目标都能够在人的一生中实现。我想讨论的是，在承认人类认知能力和生命时间有限的前提下，教育究竟还能够为一个人做些什么。"
    ],
    "sections": [
      {
        "heading": "知识的阶梯与认知的起点",
        "paragraphs": [
          "假设一个学生不理解导数。我们可以退回到瞬时变化率，再退回到平均变化率、函数关系，直到找到他已经能够理解的部分。",
          "但是，这个过程是否能够无限向下拆分？",
          "我认为不能。因为无论知识被拆分得多么细致，学习者最终都需要完成某种基本的认知活动。一个人需要能够感知、区分、记忆或者建立关系，才可能在此基础上构建更加复杂的认识。",
          "即使是理解一加一等于二，也可能涉及区分不同物体、认识数量变化以及将数量与符号建立联系等活动。如果某个必要的认知功能受到严重损害，又没有可以替代它的路径，那么将数学知识继续拆分，未必能解决问题。",
          "发展心理学已经在研究这些基础问题。Feigenson、Dehaene 和 Spelke（2004）讨论了两种基础的数量表征系统：对较大数量的近似表征，以及对少量独立物体的精确追踪。在他们看来，这两个系统构成了人的基本数量直觉，也是人类独有的、更复杂的数量概念赖以形成的基础；但它们本身并不等于对精确整数和算术的完整理解〔资料1〕。",
          "Susan Carey 在《The Origin of Concepts》（2009）中讨论了核心认知与概念自举（Quinian bootstrapping），研究人类如何利用既有表征资源构建表达能力更强的新概念体系〔资料2〕。",
          "我将这个设想中的基础认知起点称为“最小认知单位”，将学习者从既有认识过渡到下一项能够理解的认识所需的最小有效增量，暂称为“最小认知阶梯”。这两个名称是本文的工作概念，并不意味着已经发现了某种不可再分的思想粒子，也不意味着科学已经证明所有知识都能够按这种方式获得。",
          "教育心理学中早有相近的思路。Gagné（1968）提出，复杂的智力技能可以分解为由较简单的从属技能构成的“学习层级”，学会一项技能通常以掌握其下层技能为前提〔资料3〕。最小认知阶梯关心的是：这样的层级要往下分到哪里，才能接上某个学习者已经会的东西。"
        ]
      },
      {
        "heading": "复杂知识如何从简单认识中生长？",
        "paragraphs": [
          "一个已经掌握函数、三角函数和求导法则的人，在计算复合函数的导数时，不必每次都重新理解这些概念的全部底层细节。",
          "学习的过程可能不仅是积累知识，也是重新组织知识。已经掌握的多个概念可以形成新的认知组块，而这些组块又能成为进一步学习的基础。",
          "认知负荷理论指出，学习者需要同时处理多少相互作用的信息元素，既取决于内容本身，也取决于学习者已有的知识结构；恰当的教学指导也应随着学习者熟练程度发生变化〔资料4〕。",
          "这意味着，同一个知识点对某个学生只需要跨越一步，对另一个学生却可能需要十几个步骤。更重要的是，理解复杂关系并不总能通过继续细分单独的知识元素实现。有时需要改变表征：将符号转化成图像、将抽象关系转化成可以直接操作的对象，或者寻找另一条解释路径。",
          "Falmagne 与 Doignon 的学习空间理论（Learning Spaces）提供了一种可以描述知识状态及其逐步变化的数学框架。在这一框架中，学习者在已有知识基础上下一步可以学习的内容，构成其当前知识状态的“外缘”〔资料5〕。但数学模型中的可达性来自其定义与公理，不能直接被视为现实人脑能够掌握任意知识的证明。",
          "我希望的教学，不是一条所有人必须按顺序走完的单向阶梯，而是一张能够根据学习者当前状态选择路径的知识网络。"
        ]
      },
      {
        "heading": "从班级的最后一名学生开始",
        "paragraphs": [
          "如果某种教学体系只适用于班级中基础较好的学生，那么没有跟上的学生就需要独自承担补足前置知识的成本。新的教学内容不断建立在旧内容之上，最初很小的理解缺口就可能不断累积。",
          "我更希望从最需要帮助的学生出发，验证教学体系能否找到他可以跨越的阶梯。",
          "Vygotsky（1978）提出的“最近发展区”与此相近：它指学习者独立解决问题所达到的水平，与在成人指导下或同更有能力的同伴合作时所能达到的水平之间的距离〔资料6〕。值得搭建的阶梯就落在这个区间里：学生暂时还不能独自跨过，但在恰当的帮助下能够跨过。",
          "如果这些阶梯已经构建起来，那么对于掌握了前置知识的学生，我们可以让他们跳过相应部分，直接进入更高层次的学习，而不是要求全班维持相同进度。",
          "这与布鲁姆的掌握学习理论存在联系。Bloom（1968）把学生达到掌握所需的时间、教学质量和允许的学习时间等因素纳入教学设计，认为大多数学生（他估计可能超过九成）都能够掌握所教的内容，而不是简单接受固定教学条件下必然有一部分学生学不会〔资料7〕。",
          "不过，成绩排名最后的学生不一定在每个领域都是最弱的。有人困难在语言，有人困难在数量关系，有人困难在空间表征。因此，我们真正需要覆盖的是不同类型的认知困难与起点，而不是以一个人的成绩代表所有人。",
          "**以最困难的学习者检验教育的可达性，却不以他们的学习速度限制其他人。**",
          "最小阶梯应当是教学系统必要时能够提供的精细程度，而不是每个人都必须经历的学习粒度。"
        ]
      },
      {
        "heading": "人没有无限的学习时间",
        "paragraphs": [
          "即使一项知识在理论上可以被某个人理解，也不能据此认为它在现实中对这个人可达。",
          "人只存在于有限的生命时间内。假设掌握一个目标所需的最短可行时间为 T，而这个人能够投入的学习时间为 L，那么 T 不超过 L 是实现这个学习目标的必要条件之一。",
          "一个人最终一生没有学会某项知识，这是其生命中的实际结果；但它不等于已经证明任何其他教学路径都无法帮助他学会。两者的区别，决定了我们是否还应该寻找更好的路径。",
          "如果一个学习目标需要花费超过剩余寿命的时间，那么即使它在无限时间的设想中可以实现，对这个人的现实生命也没有可达性。",
          "因此，最小阶梯不是最优阶梯。将所有知识拆到最细可能增加学习时间；跨得太大又可能导致理解失败。教育需要在可理解性与效率之间寻找适合个人的路径。",
          "如果原本需要十年才能掌握的知识能够在两年内掌握，节省的八年就不只是教育效率指标，而是一个人可以自由支配的生命时间。"
        ]
      },
      {
        "heading": "不放弃学生，不等于强制他学习某项知识",
        "paragraphs": [
          "我承认，人类可能存在真正的生理认知边界。某个大脑无法完成必要的认知过程时，教学也可能有其极限。",
          "长期、适当的学习干预没有带来明显改善，可以成为重新评估目标的理由，但它不能单独证明生理极限已经达到。我们还需要排查教学质量、前置知识、身体状况、测量敏感性以及其他可行路径。生理边界的判断尤其需要独立的专业研究，而不能仅由教师或 AI [根据成绩推断](arrogance-is-not-what-you-need#3)。",
          "即使某项学习目标暂时不值得继续投入，也不意味着应该放弃这个人。他依然可以[在其他领域发展、获得快乐](why-learn-when-ai-is-smarter#5)，并在条件变化后重新选择此前未能达到的目标。",
          "我想要的教育体系，不是为了证明每个人都可以学会一切而消耗他们的生命，而是尽可能扩大每个人在有限生命中能够自主理解和探索的范围。",
          "**在确认一个人的认知边界之前，不应该把他现在的位置，当作他一生能够抵达的位置。**"
        ]
      }
    ]
  },
  "sources": [
    {
      "en": "Feigenson, Dehaene & Spelke (2004), Trends in Cognitive Sciences 8(7), 307–314: Core systems of number",
      "zh": "Feigenson、Dehaene & Spelke（2004），《认知科学趋势》8(7)，307–314：Core Systems of Number（数量的核心系统）",
      "url": "https://doi.org/10.1016/j.tics.2004.05.002"
    },
    {
      "en": "Carey (2009), The Origin of Concepts, Oxford University Press",
      "zh": "Carey（2009），The Origin of Concepts（《概念的起源》），牛津大学出版社",
      "url": "https://doi.org/10.1093/acprof:oso/9780195367638.001.0001"
    },
    {
      "en": "Gagné (1968), Educational Psychologist 6(1), 1–9: Learning hierarchies",
      "zh": "Gagné（1968），《教育心理学家》6(1)，1–9：Learning Hierarchies（学习层级）",
      "url": "https://doi.org/10.1080/00461526809528968"
    },
    {
      "en": "Sweller, van Merriënboer & Paas (2019), Educational Psychology Review 31(2), 261–292: Cognitive architecture and instructional design: 20 years later",
      "zh": "Sweller、van Merriënboer & Paas（2019），《教育心理学评论》31(2)，261–292：Cognitive Architecture and Instructional Design: 20 Years Later（认知架构与教学设计：二十年后）",
      "url": "https://doi.org/10.1007/s10648-019-09465-5"
    },
    {
      "en": "Falmagne & Doignon (2011), Learning Spaces: Interdisciplinary Applied Mathematics, Springer",
      "zh": "Falmagne & Doignon（2011），Learning Spaces: Interdisciplinary Applied Mathematics（《学习空间》），Springer",
      "url": "https://doi.org/10.1007/978-3-642-01039-2"
    },
    {
      "en": "Vygotsky (1978), Mind in Society: The Development of Higher Psychological Processes, Harvard University Press, 79–91: Interaction between learning and development",
      "zh": "Vygotsky（1978），Mind in Society（《社会中的心智》），哈佛大学出版社，79–91：Interaction between Learning and Development（学习与发展的相互作用）",
      "url": "https://doi.org/10.2307/j.ctvjf9vz4.11"
    },
    {
      "en": "Bloom (1968), Evaluation Comment 1(2): Learning for mastery (ERIC ED053419)",
      "zh": "Bloom（1968），Evaluation Comment 1(2)：Learning for Mastery（掌握学习），ERIC ED053419",
      "url": "https://eric.ed.gov/?id=ED053419"
    }
  ]
};
