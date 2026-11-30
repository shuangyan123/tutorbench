/**
 * Journal essay "What If Knowledge Could Be Written Directly into the Brain?" (如果知识可以直接写入大脑), 2026-11-30.
 * A thought experiment, not TutorBench benchmark evidence and not medical advice. The Chinese is the original;
 * the English is a parallel translation with the same paragraphs, so the two languages line up one to one.
 * **…** marks emphasis; [n] (English) and 〔资料n〕 (Chinese) cite source n; [text](slug) links another
 * Journal essay. The essay's two figures (build-journal.mjs) separate what the cited experiments showed from
 * what the thought experiment asks, and the mechanism of learning from its content.
 * Rendered by website/prototypes/spectrum/tools/build-journal.mjs; metadata in src/cli/blog-series.ts.
 */
export const DIRECT_KNOWLEDGE_ESSAY = {
  "slug": "direct-knowledge-acquisition",
  "published": "2026-11-30",
  "en": {
    "title": "What If Knowledge Could Be Written Directly into the Brain?",
    "dek": "If we recorded every change in a brain as it came to understand something, could another person reach the same understanding without repeating the learning?",
    "description": "A thought experiment about writing knowledge directly into the brain. It separates what experiments on sea slugs, mice and human visual learning have actually shown from the far larger leap to abstract human knowledge, distinguishes changing how learning works from writing in what is learned, and asks whether copying Einstein would copy his discoveries.",
    "boundary": "This is a thought experiment about distant possibilities, not a TutorBench result and not medical advice. No technology today can write abstract knowledge into a human brain; the experiments it cites concern simple learned effects in sea slugs, mice and human visual perception. Any research that alters cognition would require informed consent, safety review and strict protection of neural data.",
    "intro": [
      "Suppose someone goes from not understanding a piece of knowledge at all to using it fluently, and we have recorded every change in their brain along the way.",
      "Could we then translate those changes into changes another person’s brain can make, so that they gain the same knowledge without repeating the learning?",
      "I don’t mean looking up answers through a brain–computer interface, or storing textbooks on a device connected to the brain. I mean adjusting the physical state of the brain so that the knowledge truly becomes part of a person’s own cognitive ability."
    ],
    "sections": [
      {
        "heading": "Does learning have to go through the usual process?",
        "paragraphs": [
          "If understanding a piece of knowledge depends on a cognitive state that a physical system can realise, then ordinary learning can be seen as one route to that state.",
          "Reading, listening to lessons, thinking and practising change the brain gradually through a long series of neural activity, until a person gains a cognitive function they did not have before.",
          "If we accept that assumption of physical realisation, we can ask a further question: is there another route, a more direct intervention, that could reach a functionally equivalent result?",
          "Technical feasibility does not follow from a physicalist position in philosophy. Even if understanding has a physical basis, we would still need to know which states are necessary, which are sufficient, and whether they can be reached safely and precisely."
        ]
      },
      {
        "heading": "Some simple learned effects can already be produced by unusual routes",
        "paragraphs": [
          "In 2018 Bédécarrats and colleagues, writing in eNeuro, reported a study of the sea slug Aplysia. They extracted RNA from the central ganglia of animals that had been given long-term sensitisation training and injected it into untrained animals. The untrained animals then showed a change in behaviour resembling long-term sensitisation, a longer-lasting defensive withdrawal reflex, and the effect depended on DNA methylation [1].",
          "This involves a fairly simple, non-associative form of learning, and it has to be interpreted with care. A research highlight in the same issue of the journal stressed that the findings do not suggest memory is encoded by RNA: by its account, what the RNA was sufficient to produce was a priming component of the engram, not the memory itself; the changes in neuronal excitability seen in the dish are unlikely to account fully for the change in behaviour; and whether the result applies to species other than Aplysia is unknown [2]. The result itself also needs further independent replication. It does not show that the full content of a memory was copied, still less that RNA could transfer human knowledge.",
          "In 2019 Vetere and colleagues, in Nature Neuroscience, reported memory formation in the absence of experience. In mice, they replaced an odour with optogenetic stimulation of one specific olfactory glomerulus, and replaced a reward or punishment with optogenetic stimulation of distinct inputs to the ventral tegmental area. The real odour never appeared in training, yet afterwards the mice approached or avoided the odour that activates that glomerulus, in line with whether the paired signal had been rewarding or aversive [3].",
          "In humans, Shibata and colleagues (2011) used decoded fMRI neurofeedback to induce, in early visual cortex, the pattern of activity that corresponds to one particular orientation, without showing the target pattern and without participants knowing what was to be learned. Afterwards, participants became better at discriminating that orientation [4].",
          "Within their own limited conditions, these experiments offer important clues: some effects of learning or memory can form through routes other than ordinary sensory experience.",
          "But only the Aplysia experiment involved transfer between individuals, and what transferred was a simple sensitisation effect; the mouse and human experiments induced their effects within the same individual. None of them wrote abstract human knowledge in at the molecular level, and none showed complex knowledge passing from one person to another."
        ]
      },
      {
        "heading": "Changing how learning works is not the same as writing in what is learned",
        "paragraphs": [
          "Suppose a molecular intervention could raise a person’s neural plasticity and make mathematics easier for them to learn. That might be a technology for enhancing the ability to learn, but it would not yet be a technology for writing mathematical knowledge.",
          "We need to distinguish two kinds of change: the general mechanisms that let learning happen, and the neural organisation that carries what has been learned.",
          "It is like two AI models trained with the same method, one on mathematics and the other on literature. Copying the training method alone does not give the second model the first model’s mathematical ability.",
          "The analogy does not mean the human brain encodes knowledge the way artificial neural networks do. It only helps show that the mechanism of learning and the particular content learned are different questions.",
          "Research on memory engrams tries to connect lasting physical changes with how memories form, persist and are retrieved [5]. But a complete description of the molecular, synaptic and network states behind a human understanding of calculus is still an unsolved problem."
        ]
      },
      {
        "heading": "If the brain could not understand before, writing knowledge means changing it",
        "paragraphs": [
          "Suppose someone lacks a cognitive ability that understanding a piece of knowledge requires.",
          "If so-called knowledge writing only added some information they could recite, without enabling them to understand it, it would not yet count as successful knowledge writing in the sense this essay means.",
          "Conversely, if the writing turned knowledge they could not understand before into something they can explain, reason with and use on their own, then the writing itself would have rebuilt a cognitive function.",
          "That change need not mean a change in the brain’s large-scale shape. Changes in neuronal excitability, in the efficiency of synaptic transmission and in patterns of network connection could also change what a nervous system is able to do.",
          "**Successfully writing understanding does not mean putting knowledge into an unchanging container. It means giving the container itself the capacity to realise that understanding.**",
          "Of course, remembering a fact can also be a valuable piece of learning. I use a stricter goal here in order to ask whether understanding that can explain, reason and transfer could be acquired directly, not to deny the value of memory."
        ]
      },
      {
        "heading": "What we need to copy may not be an identical brain",
        "paragraphs": [
          "People’s brains differ in developmental history, prior knowledge and neural organisation. So copying a set of changes directly from learner A may not produce the same result in learner B.",
          "I would rather look for individual changes that give B the same target function than require B to become A in every physical detail.",
          "Multiple realizability, an idea from the philosophy of mind, holds that the same mental function may be realised by different physical states [6]. That gives our thought experiment a conceptual frame, but it does not prove that converting knowledge between individuals is possible.",
          "If such a technique were ever studied with a new symbolic-rule task the participants had never met, the key test should not be whether they can repeat a trained answer, but whether they can explain the rule on their own, solve tasks they have not seen, transfer what they learned, and still have that ability long afterwards.",
          "It would also have to be confirmed that existing memories, personality and other cognitive functions had suffered no unacceptable harm. Any research that alters cognition must rest on informed consent and safety, and the neural data it produces is highly sensitive personal information that must be strictly protected. What I describe here is a distant research goal, not a human intervention that could be carried out."
        ]
      },
      {
        "heading": "If we copied Einstein, would we copy his discoveries?",
        "paragraphs": [
          "Even if we managed to transfer the knowledge Einstein had, along with the cognitive structure that supported his understanding and creativity, the new individual would not necessarily discover the next great theory in physics.",
          "Having the ability to discover and actually making a discovery are different things.",
          "Research results depend not only on cognitive ability and existing knowledge, but also on the research environment, the time one can give, experimental conditions, the paths one chooses to explore, and whatever chance is involved along the way.",
          "Suppose two people’s relevant initial physical states and outside conditions were exactly the same. Under strict determinism, with a single law of evolution, they should reach the same result. But if the world contains intrinsic randomness that can affect later cognitive processes, the same starting state could still lead to different outcomes [7].",
          "This is not to say that quantum randomness has been shown to determine creative thought. Probability can also reflect our incomplete knowledge of the conditions, rather than fundamental randomness in the world. And even without settling the question of determinism first, we can still separate ability from achievement in open-ended research.",
          "So judging cognitive enhancement may need to move from asking whether it guarantees a particular discovery to asking how likely it is, under given conditions, to complete a class of unknown tasks, and where the boundaries of that ability lie.",
          "If humans could one day change their own cognitive structure, we would not need to aim only at copying a genius brain that already existed. Whether different but powerful cognitive structures could widen the space of ideas that humans explore together is another hypothesis worth studying, not a conclusion that has been confirmed."
        ]
      },
      {
        "heading": "Leaving a limited life for what you truly want to explore",
        "paragraphs": [
          "Earlier I imagined finding the [minimal cognitive steps](minimal-cognitive-steps) to make learning more efficient within a limited life. Direct knowledge acquisition raises a more radical possibility: that people would no longer need to repeat, step by step, the whole cognitive process others went through to gain a particular piece of knowledge.",
          "If such technology became possible, a person might spend the time it saves on exploring the parts of the world they genuinely care about, without cognitive alteration becoming yet another competition they are forced to join.",
          "But I don’t think ordinary learning should disappear. People could still choose to [learn for themselves](why-learn-when-ai-is-smarter#1), for the joy that comes with understanding. Freedom to acquire knowledge should include the freedom to choose how to learn.",
          "**If these technologies became possible, writing knowledge could carry people to what is already known, and enhancing cognition could widen the unknown they are able to explore. But having the ability to discover does not mean a discovery has happened.**"
        ]
      }
    ]
  },
  "zh": {
    "title": "如果知识可以直接写入大脑",
    "dek": "如果完整记录一个人学会某项知识时大脑的全部变化，另一个人能否不必重复学习，就获得同样的理解？",
    "description": "一个关于把知识直接写入大脑的思想实验。区分海兔、小鼠和人类视觉学习实验真正显示了什么，与通往人类抽象知识还有多远；区分改变学习机制与写入学习内容；并追问复制爱因斯坦能否复制他的发现。",
    "boundary": "本文是关于远期可能性的思想实验，不是 TutorBench 的评测结果，也不是医学建议。目前没有任何技术能把抽象知识写入人脑；文中引用的实验涉及海兔、小鼠和人类视觉知觉中的简单学习效果。任何改变认知的研究都必须以知情同意、安全审查和对神经数据的严格保护为前提。",
    "intro": [
      "假设一个人从完全不理解某项知识，到最终能够熟练运用它，我们完整记录了这段学习过程中他的大脑发生的变化。",
      "那么，我们能否将这些改变转化为另一个人的大脑可以实现的改变，使后者无需重复原有的学习过程，就能获得相同的知识？",
      "我希望讨论的不是借助脑机接口查询答案，也不是将教材储存于某种连接大脑的设备中，而是通过对大脑物理状态的调整，使知识真正成为一个人自身的认知能力。"
    ],
    "sections": [
      {
        "heading": "学习是否必须经历传统的学习过程？",
        "paragraphs": [
          "如果知识理解依赖于某种可以被物理系统实现的认知状态，那么传统学习可以被视为到达这个状态的一种路径。",
          "阅读、听课、思考和实践，通过一系列神经活动使大脑逐渐产生变化。最终，一个人获得此前不具备的认知功能。",
          "在接受这种物理实现的假设下，我们可以提出一个进一步的问题：是否存在另一条路径，能够通过更直接的干预实现功能上等价的结果？",
          "这里不能从物理主义的哲学立场直接推出技术可行性。即使理解具有物理基础，我们仍然需要知道哪些状态是必要的、哪些是充分的，以及是否可以安全、精确地到达它们。"
        ]
      },
      {
        "heading": "一些简单的学习效果，已经可以通过非常规路径形成",
        "paragraphs": [
          "2018 年，Bédécarrats 等人在 eNeuro 发表了一项关于海兔（Aplysia）的研究。研究者从接受过长期敏化训练的海兔中枢神经节提取 RNA，注射到未经训练的海兔体内；后者随后出现了类似长期敏化的行为变化，即一种防御性缩回反射的持续时间延长，而这一效应依赖 DNA 甲基化〔资料1〕。",
          "这一结果涉及一种较简单的非联结学习，对它的解释需要保持谨慎。同一期刊登的研究亮点文章特别指出，这些发现并不表明记忆由 RNA 编码：按照它的解读，RNA 足以引发的是记忆痕迹中的一种“启动”成分，而不是记忆本身；在培养皿中观察到的神经元兴奋性变化，也不太可能完全解释行为上的变化；这一结果是否适用于海兔以外的物种，目前仍不清楚〔资料2〕。这一结果本身也还需要更多独立重复。它不能证明完整的记忆内容已被复制，更不能据此推断 RNA 能够转移人类知识。",
          "2019 年，Vetere 等人在《自然·神经科学》（Nature Neuroscience）发表了关于“没有经历的记忆形成”的研究。研究者用光遗传学刺激小鼠的一个特定嗅小球，代替真实的气味；再用光遗传学刺激腹侧被盖区的不同输入通路，代替奖励或厌恶刺激。训练中真实气味从未出现，小鼠之后却对与这个嗅小球对应的气味表现出趋近或回避，方向与配对信号是奖励还是厌恶相一致〔资料3〕。",
          "在人类研究中，Shibata 等人（2011）利用解码功能磁共振神经反馈，在不呈现目标图案、参与者也不知道要学什么的情况下，在早期视觉皮层诱导出与某一特定朝向对应的活动模式。之后，参与者辨别这一朝向的能力有所提高〔资料4〕。",
          "这些实验在各自限定的条件下提供了重要线索：某些学习或记忆效果可以通过不同于常规感官体验的路径形成。",
          "但三项研究中，只有海兔实验涉及个体之间的转移，转移的也只是一种简单的敏化效应；小鼠和人类实验都是在同一个体内部诱导的。它们没有实现人类抽象知识的分子写入，也没有验证跨个体的复杂知识迁移。"
        ]
      },
      {
        "heading": "改变学习机制，不等于写入知识内容",
        "paragraphs": [
          "假设一种分子干预能够提高人的神经可塑性，使一个人更容易学习数学，那么它可能是一种学习能力增强技术，却还不是数学知识写入技术。",
          "我们需要区分两类变化：支持学习发生的一般机制，以及承载特定学习内容的神经组织。",
          "就像两个 AI 模型可以使用相同的训练方法，一个学习数学，另一个学习文学。仅仅复制训练方法，并不能让第二个模型获得第一个模型的数学能力。",
          "这一比喻并不意味着人脑与人工神经网络具有相同的知识编码机制。它只是帮助我们说明，学习机制与具体学习内容不是同一个问题。",
          "记忆痕迹研究试图连接长期的物理变化与记忆的形成、维持及提取〔资料5〕。但能够完整描述人类微积分理解的分子、突触和神经网络状态，仍然属于未解决的问题。"
        ]
      },
      {
        "heading": "如果原来的大脑不能理解，写入知识就需要改变它",
        "paragraphs": [
          "假设一个人原本缺少理解某项知识所必要的认知能力。",
          "如果所谓的知识写入仅仅为他增加了一些可背诵的信息，却没有使他能够理解这些信息，那么在本文所讨论的意义上，它还不能称为成功的知识写入。",
          "反过来，如果写入过程使原本无法理解的知识成为他能够独立解释、推理和运用的内容，那么写入本身就实现了某种认知功能的重构。",
          "这里的改变不一定意味着大脑宏观形态发生变化。神经元兴奋性、突触传递效率和网络连接关系等变化，同样可能改变神经系统能够实现的功能。",
          "**成功写入理解，不是将知识放入一个不变的容器，而是使这个容器本身具有实现该理解的能力。**",
          "当然，记住一个事实也可以是有价值的知识习得。本文采用更严格的目标，是为了探讨能否直接获得具有解释、推理和迁移能力的理解，而不是否定记忆的价值。"
        ]
      },
      {
        "heading": "我们需要复制的可能不是完全相同的大脑",
        "paragraphs": [
          "人与人的大脑在发育经历、原有知识和神经组织等方面并不完全相同。因此，直接复制学习者 A 的某组变化，未必能够在学习者 B 身上获得相同的结果。",
          "我更希望寻找能够使 B 获得同样目标功能的个体化改变，而不是要求 B 在每一个物理细节上都变成 A。",
          "心灵哲学中的多重实现性（Multiple Realizability）提出，相同的心理功能可能由不同的物理状态实现〔资料6〕。这为我们的思想实验提供了一个概念框架，但并没有证明跨个体知识转换必然可行。",
          "假如可以通过一项受试者此前从未接触过的新符号规则任务研究这种技术，那么验证的关键，不应是受试者是否能够复述某个训练答案，而是能否独立解释规则、完成未见过的任务、进行迁移，并在较长时间后仍然保留这种能力。",
          "同时还必须确认原有的记忆、人格和其他认知功能没有受到不可接受的损害。涉及认知改造的任何研究都必须以自主同意和安全为前提，由此产生的神经数据也属于高度敏感的个人信息，必须严格保护。这里讨论的是远期研究目标，而不是可以实施的人体干预方案。"
        ]
      },
      {
        "heading": "复制爱因斯坦，能否复制科学发现？",
        "paragraphs": [
          "即使我们成功迁移了爱因斯坦掌握的知识，以及支持这些知识理解和创造的认知结构，新的个体也未必能够发现下一项伟大的物理理论。",
          "拥有发现的能力，与实际完成发现，是不同的事情。",
          "研究成果除了依赖认知能力和既有知识，还取决于研究环境、可以投入的时间、实验条件、所选择的探索路径，以及其中可能存在的偶然性。",
          "如果假设两个人的全部相关初始物理状态与外界条件完全相同，在严格决定论且演化规律唯一的情况下，二者应当得到相同的结果。但如果世界存在能够影响后续认知过程的内禀随机性，即便初始状态相同，后续结果也可能不同〔资料7〕。",
          "这不是说量子随机性已经被证明决定了创造性思维。概率也可以反映我们对条件的认知不完整，而不一定意味着世界具有根本的随机性。即使不预先解决决定论问题，我们仍然可以把开放性研究中的能力与成就区分开来。",
          "因此，对认知增强的评价可能需要从是否保证某项发现，转向在给定条件下完成一类未知任务的可能性与能力边界。",
          "如果未来人类能够改变自己的认知结构，我们也不必只追求复制一种已经存在的天才大脑。不同但强大的认知结构是否能够扩大人类共同探索的思想空间，是另一个值得研究的假设，而非已经得到证实的结论。"
        ]
      },
      {
        "heading": "将有限的生命留给自己真正想探索的事物",
        "paragraphs": [
          "此前我设想过，通过寻找[最小认知阶梯](minimal-cognitive-steps)，提高人在有限生命中的学习效率。直接知识习得则提出了一种更激进的可能：让人不再需要逐一重复前人为获得特定知识所经历的全部认知过程。",
          "如果这种技术能够实现，一个人可能将节省下来的生命时间用于探索自己真正感兴趣的世界，而不必将认知改造变成另一种被迫参与的竞争。",
          "但我并不认为传统学习就应该消失。人依然可以为了理解过程中产生的快乐，自主选择[亲自学习](why-learn-when-ai-is-smarter#1)。知识获取的自由，应当同时包含选择学习方式的自由。",
          "**如果这些技术能够实现，知识的写入可以让人抵达已知，认知能力的增强可以扩大人所能探索的未知。但拥有发现的能力，并不意味着发现已经发生。**"
        ]
      }
    ]
  },
  "sources": [
    {
      "en": "Bédécarrats, Chen, Pearce, Cai & Glanzman (2018), eNeuro 5(3), ENEURO.0038-18.2018: RNA from trained Aplysia can induce an epigenetic engram for long-term sensitization in untrained Aplysia (open access)",
      "zh": "Bédécarrats、Chen、Pearce、Cai & Glanzman（2018），eNeuro 5(3)，ENEURO.0038-18.2018：RNA from Trained Aplysia Can Induce an Epigenetic Engram for Long-Term Sensitization in Untrained Aplysia（受训海兔的 RNA 可在未受训海兔中诱导长期敏化的表观遗传记忆痕迹，开放获取）",
      "url": "https://doi.org/10.1523/ENEURO.0038-18.2018"
    },
    {
      "en": "Carney (2018), eNeuro 5(3), ENEURO.0193-18.2018, research highlight: An emerging role for RNA in a memory-like behavioral effect in Aplysia",
      "zh": "Carney（2018），eNeuro 5(3)，ENEURO.0193-18.2018，研究亮点：An Emerging Role for RNA in a Memory-Like Behavioral Effect in Aplysia（RNA 在海兔类记忆行为效应中的新角色）",
      "url": "https://doi.org/10.1523/ENEURO.0193-18.2018"
    },
    {
      "en": "Vetere et al. (2019), Nature Neuroscience 22(6), 933–940: Memory formation in the absence of experience",
      "zh": "Vetere 等（2019），《自然·神经科学》22(6)，933–940：Memory Formation in the Absence of Experience（没有经历的记忆形成）",
      "url": "https://doi.org/10.1038/s41593-019-0389-0"
    },
    {
      "en": "Shibata, Watanabe, Sasaki & Kawato (2011), Science 334(6061), 1413–1415: Perceptual learning incepted by decoded fMRI neurofeedback without stimulus presentation",
      "zh": "Shibata、Watanabe、Sasaki & Kawato（2011），《科学》334(6061)，1413–1415：Perceptual Learning Incepted by Decoded fMRI Neurofeedback Without Stimulus Presentation（不呈现刺激、由解码功能磁共振神经反馈诱发的知觉学习）",
      "url": "https://doi.org/10.1126/science.1212003"
    },
    {
      "en": "Josselyn & Tonegawa (2020), Science 367(6473), eaaw4325: Memory engrams: recalling the past and imagining the future",
      "zh": "Josselyn & Tonegawa（2020），《科学》367(6473)，eaaw4325：Memory Engrams: Recalling the Past and Imagining the Future（记忆痕迹：回忆过去与想象未来）",
      "url": "https://doi.org/10.1126/science.aaw4325"
    },
    {
      "en": "Bickle, “Multiple Realizability”, Stanford Encyclopedia of Philosophy (substantive revision 2020)",
      "zh": "Bickle，“Multiple Realizability”（多重实现性），《斯坦福哲学百科全书》（2020 年实质修订版）",
      "url": "https://plato.stanford.edu/entries/multiple-realizability/"
    },
    {
      "en": "Hoefer, “Causal Determinism”, Stanford Encyclopedia of Philosophy, Spring 2024 edition",
      "zh": "Hoefer，“Causal Determinism”（因果决定论），《斯坦福哲学百科全书》2024 年春季版",
      "url": "https://plato.stanford.edu/archives/spr2024/entries/determinism-causal/"
    }
  ]
};
