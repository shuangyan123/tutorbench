/**
 * Journal essay "Can We Measure the Limits of Human Cognition?" (人类的认知极限能否被测量？), 2026-11-30.
 * Editorial argument, not TutorBench benchmark evidence. The Chinese is the original; the English is a
 * parallel translation with the same paragraphs, so the two languages line up one to one.
 * **…** marks emphasis; [n] (English) and 〔资料n〕 (Chinese) cite source n; [text](slug) links another
 * Journal essay. The essay's two tables are figures (build-journal.mjs), after the paragraphs that lead
 * into them.
 * Rendered by website/prototypes/spectrum/tools/build-journal.mjs; metadata in src/cli/blog-series.ts.
 */
export const COGNITIVE_LIMITS_ESSAY = {
  "slug": "measuring-cognitive-limits",
  "published": "2026-11-30",
  "en": {
    "title": "Can We Measure the Limits of Human Cognition?",
    "dek": "When a student makes no progress for a long time, has teaching not yet found the right step, or has the brain reached its limit?",
    "description": "When a student makes no progress, how can we tell a problem with the teaching from a physiological limit? Drawing on engram research, brain-imaging studies of maths tutoring, synaptic-density PET and metaplasticity, the essay asks what today’s tools can and cannot measure, and how “the limits of cognition” could become a testable question.",
    "boundary": "This is an opinion essay, not a TutorBench result and not medical advice. The comprehensive, continuous molecular-level observation it imagines does not exist today. The brain-imaging studies it cites are small, group-level studies; they cannot be used to diagnose any individual’s learning potential or intellectual ceiling.",
    "intro": [
      "A student has been taught for a long time and still shows no clear progress. How do we tell whether the teaching has not yet found the right [cognitive step](minimal-cognitive-steps) for them, or whether their physiology now limits how much further they can learn?",
      "I don’t think exam results alone can answer that.",
      "I would like to approach learning from another angle: to observe, continuously, what changes in the brain itself before, during and after a clearly defined learning task, and in particular to try to explain differences between learners at the molecular level."
    ],
    "sections": [
      {
        "heading": "Why does learning change the brain?",
        "paragraphs": [
          "From the standpoint of neuroscience, learning is not a matter of placing information that exists independently of matter into the brain. It has to be carried out by the nervous system, and may come with lasting physical changes.",
          "Research on memory already spans many levels: neuronal excitability, the efficiency of synaptic transmission, intracellular signalling and synaptic connections. Some forms of long-term memory also involve gene expression and protein synthesis.",
          "Josselyn and Tonegawa’s 2020 review of memory engrams discusses the roles of neuronal excitability and synaptic plasticity in forming and retrieving memories [1].",
          "But there are at least three different questions here: whether the brain has changed; whether those changes support learning the target knowledge; and whether they can tell us how much learning potential the brain still has.",
          "Detecting a molecular change does not mean someone has understood a concept. Detecting none does not mean their brain can no longer learn."
        ]
      },
      {
        "heading": "Why does the same teaching lead to different results?",
        "paragraphs": [
          "Being born in the same year as Einstein does not, I think, give someone the same cognitive abilities. A person’s brain is shaped by many factors: innate conditions, development, environment and years of learning.",
          "Falk and colleagues (2013) used 14 previously unpublished photographs of Einstein’s brain, taken after his death, to describe and make a preliminary analysis of some unusual features of his cerebral cortex [2]. But a study like this cannot establish whether those features were innate, the result of a lifetime of thinking, or both, and Einstein’s cognitive abilities cannot be read off them directly.",
          "So what interests me more is not comparing two people’s brains at the end, but observing the whole course of their learning.",
          "If two people receive teaching towards the same goal and one comes to understand while the other does not, could we find neurobiological changes associated with that difference? And if we did, could we tell which changes caused the success, rather than followed from it?",
          "This is not a hunt for some so-called intelligence molecule. It is an attempt to understand how cognitive activity is realised in the brain."
        ]
      },
      {
        "heading": "Research has already tried to connect teaching with changes in the brain",
        "paragraphs": [
          "In 2013 Supekar and colleagues, writing in PNAS, studied how differently 24 third-graders improved at arithmetic over eight weeks of one-to-one maths tutoring. None of the behavioural measures taken beforehand, including IQ, working memory and maths ability, predicted who would improve most; the volume of the hippocampus before tutoring, and its functional connectivity with prefrontal regions and the basal ganglia, did have some predictive value [3].",
          "In 2015 Iuculano and colleagues, in Nature Communications, compared 15 children aged 7 to 9 with mathematical learning disabilities and 15 typically developing children before and after eight weeks of tutoring, using behavioural tests and functional MRI. As the first group’s arithmetic improved, the atypical patterns of activity in the brain regions involved moved towards those of their typically developing peers [4].",
          "These results show that teaching interventions and changes in neural activity can be studied within one framework. But both samples were small, and neither study shows that brain images can determine a person’s ultimate intellectual ceiling, or provides a reliable method of molecular diagnosis for individuals.",
          "What I hope for is to build on longitudinal studies like these and understand the cellular and molecular processes behind changes in neural networks."
        ]
      },
      {
        "heading": "What can we measure today?",
        "paragraphs": [
          "Roughly, this is what some common ways of measuring the living human brain can tell us, and what they cannot answer directly:",
          "In 2016 Finnema and colleagues showed that a PET tracer binding to SV2A (synaptic vesicle glycoprotein 2A) could be used to study synaptic density in the living human brain [5]. In 2024 Johansen and colleagues used high-resolution PET in 33 healthy volunteers to build a three-dimensional atlas of this synaptic marker across the human brain [6].",
          "But each of these techniques observes only certain scales and certain targets. The SV2A signal is only a proxy for synaptic density, not a reading of how much someone knows or how much more they could learn. Methods such as single-cell sequencing and microscopy give finer mechanistic detail in animal models, but they can hardly serve as repeated, non-destructive measurements of the whole living human brain.",
          "The comprehensive, continuous molecular observation I imagine is not something these tools can do today."
        ]
      },
      {
        "heading": "From neuroplasticity to the study of remaining learning potential",
        "paragraphs": [
          "What I really want to know is not only what has already changed in a person’s brain, but how much more change that supports learning it can still undergo under given conditions.",
          "Abraham and Bear (1996) described metaplasticity: earlier activity at a synapse can change how readily it undergoes plastic change later [7]. In other words, plasticity itself can change. But metaplasticity at the level of synapses cannot be read directly as a person’s overall intellectual ceiling.",
          "We can imagine four kinds of observation:",
          "The last case deserves particular attention, but it still does not by itself prove a physiological limit."
        ]
      },
      {
        "heading": "How could this idea become a testable question?",
        "paragraphs": [
          "I would start from a learning task with a clear standard of mastery, rather than trying to measure a person’s overall intelligence directly.",
          "A study could compare different ways of teaching, measure performance, delayed retention and transfer to new situations repeatedly, and, where ethics allow, collect matching non-invasive neural measurements. It would need to control for starting knowledge, learning time, fatigue, health and measurement error, separate prediction from causation, and check in an independent sample whether the conclusions hold.",
          "Causal tests of molecular mechanisms should rely on ethical basic research, not on invasive procedures performed on children, without clinical or scientific necessity, to judge their potential.",
          "Even if no substantial improvement is seen after high-quality intervention, the most we can do is judge the current boundary of what is reachable, for that task, that period, that precision of measurement and the interventions actually tested. Inferring a physiological mechanism behind it needs independent biological evidence. Showing that no future route could ever work is a far harder problem.",
          "So what I hope for is better estimates of learning potential that help people find paths of learning that suit them, or seek recovery of function and assistive technology where they need it, not brain measures used to decide in advance who deserves to keep learning. Neural data like this is highly sensitive personal information: it should be strictly protected, and never become grounds for a permanent label on a student.",
          "**If the limits of education turn out to be tied to the physical limits of the brain, then understanding those limits should serve to widen what people can do, not to narrow it.**"
        ]
      }
    ]
  },
  "zh": {
    "title": "人类的认知极限能否被测量？",
    "dek": "一个学生长期没有进步，是教学还没有找到适合他的阶梯，还是大脑已经到了边界？",
    "description": "一个学生长期没有进步时，如何区分教学方法的问题与生理条件的限制？从记忆痕迹、数学辅导的脑成像研究、突触密度 PET 和元可塑性出发，讨论今天的技术能测量什么、不能测量什么，以及怎样把“认知极限”变成可以检验的问题。",
    "boundary": "本文是观点文章，不是 TutorBench 的评测结果，也不是医学建议。文中设想的全面、动态的分子层面观测目前并不存在；引用的脑成像研究都是小样本的群体层面研究，不能用来诊断个人的学习潜力或智力上限。",
    "intro": [
      "一个学生接受了很长时间的教学，却始终没有表现出明显的进步。我们如何判断，是教学方法没有找到适合他的[认知阶梯](minimal-cognitive-steps)，还是他的生理条件已经限制了进一步学习的可能性？",
      "单凭考试成绩，我认为很难回答这个问题。",
      "我想从另一个角度研究学习：在一段明确的学习任务开始之前、进行之中以及结束之后，持续观测大脑本身发生了什么变化，尤其尝试从分子层面解释不同学习者的差异。"
    ],
    "sections": [
      {
        "heading": "学习为什么会改变大脑？",
        "paragraphs": [
          "在神经科学看来，学习并不是将一种独立于物质的信息放进大脑。它需要通过神经系统实现，并可能伴随持久的物理变化。",
          "神经科学对记忆的研究已经涉及神经元兴奋性、突触传递效率、细胞内信号及突触连接等多个层面。某些形式的长期记忆还涉及基因表达与蛋白质合成。",
          "Josselyn 与 Tonegawa（2020）关于记忆痕迹（Engram）的综述，讨论了神经元兴奋性与突触可塑性在记忆形成和提取中的作用〔资料1〕。",
          "但是，这里至少存在三个不同的问题：大脑是否发生变化，这些变化是否支持目标知识的习得，以及这些变化能否说明大脑还有多少学习潜力。",
          "检测到分子变化，并不意味着一个人已经理解了某个概念。没有检测到变化，也不意味着其大脑已经失去了继续学习的可能性。"
        ]
      },
      {
        "heading": "同样的教学，为什么会产生不同的结果？",
        "paragraphs": [
          "我认为，一个人与爱因斯坦出生在同一年，并不意味着他们拥有相同的认知能力。人的大脑会受到先天条件、发育经历、环境及长期学习活动等多种因素影响。",
          "Falk 等人（2013）根据爱因斯坦去世后拍摄、此前未发表的 14 张大脑照片，描述并初步分析了其大脑皮层形态中的一些非典型特征〔资料2〕。但这类研究无法确定这些特征究竟是先天产生的、长期思考所造成的，还是二者共同作用的结果，也不能从这些形态直接推断出爱因斯坦的认知能力。",
          "因此，我更感兴趣的不是比较两个人最终的大脑形态，而是观测他们学习的全过程。",
          "如果两个人接受同一目标的学习干预，其中一人最终形成了理解，而另一人没有，我们是否能够发现与这种差异相关的神经生物学变化？如果找到了，又能否确定哪些变化是学习成功的原因，而非成功之后产生的结果？",
          "这不是简单地寻找一种所谓的智力分子，而是理解认知活动在大脑中如何被实现。"
        ]
      },
      {
        "heading": "已经有研究尝试连接教学和大脑变化",
        "paragraphs": [
          "2013 年，Supekar 等人在《美国国家科学院院刊》（PNAS）发表研究，考察 24 名三年级儿童在八周一对一数学辅导中的算术学习差异。辅导前测得的智商、工作记忆和数学能力等行为指标，都没能预测谁进步更多；辅导开始前海马体的体积，以及它与前额叶皮层、基底神经节的功能连接，却对随后的进步幅度具有一定预测价值〔资料3〕。",
          "2015 年，Iuculano 等人在《自然·通讯》（Nature Communications）发表另一项研究，比较了 15 名有数学学习障碍的儿童和 15 名典型发展儿童（7 至 9 岁）在八周辅导前后的表现和功能磁共振成像结果。研究观察到，前一组儿童的算术表现改善的同时，相关脑区原本异常的活动模式也趋近于典型发展儿童〔资料4〕。",
          "这些结果说明，学习干预与神经活动变化可以被放在同一研究框架中考察。但两项研究的样本都很小，它们并没有证明大脑图像可以确定一个人的最终智力上限，也没有建立一套可靠的个体分子诊断方法。",
          "我所期待的是在这类纵向研究的基础上，进一步理解神经网络变化背后的细胞与分子过程。"
        ]
      },
      {
        "heading": "我们目前能够测量什么？",
        "paragraphs": [
          "几种常用的活体人脑测量技术，各自能提供什么、不能直接回答什么，大致如下：",
          "2016 年，Finnema 等人展示了使用靶向 SV2A（突触囊泡糖蛋白 2A）的 PET 示踪剂研究活体人脑突触密度的可能性〔资料5〕。2024 年，Johansen 等人利用高分辨率 PET，以 33 名健康受试者的数据构建了这一突触标志物在人脑中的三维图谱〔资料6〕。",
          "但这些技术只能观测特定尺度与特定对象。SV2A 信号也只是突触密度的代理指标，不是知识数量或者剩余学习潜力的读数。单细胞测序、显微成像等研究手段在动物模型中可以提供更细的机制信息，却难以作为活体人类全脑的重复、无损测量工具。",
          "我设想中的全面动态分子观测，并不是目前这些工具已经能够实现的能力。"
        ]
      },
      {
        "heading": "从神经可塑性走向对剩余学习潜力的研究",
        "paragraphs": [
          "我真正希望了解的，不只是一个人的大脑已经发生了哪些改变，而是它在特定条件下还能够发生多少支持学习的改变。",
          "Abraham 与 Bear（1996）讨论过元可塑性（Metaplasticity）：突触此前的活动与状态可以影响未来发生可塑性改变的倾向〔资料7〕。这意味着，可塑性本身也可能发生变化。不过，突触层面的元可塑性并不能直接被解释为一个人的整体智力上限。",
          "我们可以设想以下四种观察结果：",
          "最后一种情况尤其值得关注，但仍不足以直接证明生理极限。"
        ]
      },
      {
        "heading": "如何让这种设想成为可检验的问题？",
        "paragraphs": [
          "我会从一个有明确掌握标准的学习任务开始，而不是直接试图测量一个人的整体智力。",
          "在研究设计中，可以比较不同的教学方式，重复测量行为表现、延迟保持和新情境迁移，并在伦理允许的条件下获取相应的非侵入性神经测量数据。需要控制起始知识、学习时间、疲劳、健康状况和测量误差等因素，区分预测关系与因果关系，并在独立样本中检验结论是否成立。",
          "对于分子机制的因果验证，应依赖符合伦理的基础研究，而不是为了判断学生潜力，对儿童进行没有临床或科学必要性的侵入性操作。",
          "即使经过高质量干预仍没有观察到实质性改善，我们至多可以在特定任务、期限、测量精度和已验证干预范围内，提出当前可达边界的判断。要进一步推断其生理机制，需要独立的生物学证据。要证明一切未来路径都不可能有效，则是远为困难的问题。",
          "因此，我希望未来能够获得更精确的学习潜力估计，以帮助人们找到适合自己的学习路径，或者在必要时寻求功能恢复和辅助技术，而不是利用脑部指标提前决定谁有资格继续学习。这类神经数据属于高度敏感的个人信息，应当受到严格保护，也不应成为给学生贴上永久标签的依据。",
          "**如果教育的边界最终与大脑的物理边界有关，那么理解这些边界，应当是为了扩大人的可能性，而不是缩小它。**"
        ]
      }
    ]
  },
  "sources": [
    {
      "en": "Josselyn & Tonegawa (2020), Science 367(6473), eaaw4325: Memory engrams: recalling the past and imagining the future",
      "zh": "Josselyn & Tonegawa（2020），《科学》367(6473)，eaaw4325：Memory Engrams: Recalling the Past and Imagining the Future（记忆痕迹：回忆过去与想象未来）",
      "url": "https://doi.org/10.1126/science.aaw4325"
    },
    {
      "en": "Falk, Lepore & Noe (2013), Brain 136(4), 1304–1327: The cerebral cortex of Albert Einstein: a description and preliminary analysis of unpublished photographs",
      "zh": "Falk、Lepore & Noe（2013），Brain 136(4)，1304–1327：The Cerebral Cortex of Albert Einstein（爱因斯坦的大脑皮层：对未发表照片的描述与初步分析）",
      "url": "https://doi.org/10.1093/brain/aws295"
    },
    {
      "en": "Supekar et al. (2013), PNAS 110(20), 8230–8235: Neural predictors of individual differences in response to math tutoring in primary-grade school children",
      "zh": "Supekar 等（2013），《美国国家科学院院刊》110(20)，8230–8235：Neural Predictors of Individual Differences in Response to Math Tutoring in Primary-Grade School Children（小学低年级儿童对数学辅导反应个体差异的神经预测因素）",
      "url": "https://doi.org/10.1073/pnas.1222154110"
    },
    {
      "en": "Iuculano et al. (2015), Nature Communications 6, 8453: Cognitive tutoring induces widespread neuroplasticity and remediates brain function in children with mathematical learning disabilities",
      "zh": "Iuculano 等（2015），《自然·通讯》6，8453：Cognitive Tutoring Induces Widespread Neuroplasticity and Remediates Brain Function in Children with Mathematical Learning Disabilities（认知辅导在数学学习障碍儿童中引起广泛的神经可塑性并改善脑功能）",
      "url": "https://doi.org/10.1038/ncomms9453"
    },
    {
      "en": "Finnema et al. (2016), Science Translational Medicine 8(348), 348ra96: Imaging synaptic density in the living human brain",
      "zh": "Finnema 等（2016），《科学·转化医学》8(348)，348ra96：Imaging Synaptic Density in the Living Human Brain（活体人脑突触密度成像）",
      "url": "https://doi.org/10.1126/scitranslmed.aaf6667"
    },
    {
      "en": "Johansen et al. (2024), Journal of Neuroscience 44(33), e1750232024: An in vivo high-resolution human brain atlas of synaptic density (open access)",
      "zh": "Johansen 等（2024），《神经科学杂志》44(33)，e1750232024：An In Vivo High-Resolution Human Brain Atlas of Synaptic Density（活体高分辨率人脑突触密度图谱，开放获取）",
      "url": "https://doi.org/10.1523/JNEUROSCI.1750-23.2024"
    },
    {
      "en": "Abraham & Bear (1996), Trends in Neurosciences 19(4), 126–130: Metaplasticity: the plasticity of synaptic plasticity",
      "zh": "Abraham & Bear（1996），《神经科学趋势》19(4)，126–130：Metaplasticity: The Plasticity of Synaptic Plasticity（元可塑性：突触可塑性的可塑性）",
      "url": "https://doi.org/10.1016/S0166-2236(96)80018-X"
    }
  ]
};
