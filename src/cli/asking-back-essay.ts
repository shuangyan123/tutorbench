/**
 * Journal essay "Stop Answering Me with Questions"
 * (别再反问我了), 2026-12-25, for issue 2, "A hint, or the answer?".
 * Editorial argument, not TutorBench benchmark evidence. The Chinese is the original; the English is a
 * parallel translation with the same paragraphs, so the two languages line up one to one.
 * **…** marks emphasis; [n] (English) and 〔资料n〕 (Chinese) cite source n; [text](slug) links another
 * Journal essay, [text](slug#n) its section n; a paragraph starting with "> " is a spoken line.
 * Rendered by website/prototypes/spectrum/tools/build-journal.mjs; metadata in src/cli/blog-series.ts.
 */
export const ASKING_BACK_ESSAY = {
  slug: "stop-answering-me-with-questions",
  published: "2026-12-25",
  en: {
    title: "Stop Answering Me with Questions",
    dek: "Whether a question is a good one depends on whether it touches the piece I am missing.",
    description: "Being asked back is not what hurts. What hurts is question after question that never reaches the piece you are missing, and why tutors ask them.",
    boundary: "This is an opinion essay, not a TutorBench result. The conversations in it are examples written to make the point, not real replies from any product.",
    intro: [
      "A student asks a tutor:",
      "> “To solve −2x < 6 I divide both sides by −2. Why does the less-than sign have to turn into a greater-than sign?”",
      "The tutor says:",
      "> “Good question! First, tell me: what does an inequality mean?”",
      "> “It compares which is bigger.”",
      "> “Very good. And what did you do in your first step?”",
      "> “Divided both sides by −2.”",
      "> “Why did you divide by −2?”",
      "> “To get x on its own.”",
      "> “Excellent! So why do you think the sign changes?”",
      "But that is what they asked in the first place.",
      "Four questions have gone by. They got the first three right, and everything they said was something they could already do. It took quite a while, and the one thing they wanted to know they still don’t know.",
      "Being asked back like this would make me miserable. But I don’t think there is anything wrong with asking back in itself. **What hurts is that after all those questions, the piece I am missing still hasn’t come.**",
    ],
    sections: [
      {
        heading: "Change the question and it stops hurting",
        paragraphs: [
          "The same student and the same problem could also be asked this:",
          "> “3 is less than 5. Multiply both by −1 and you get −3 and −5. Which one is bigger now?”",
          "The student thinks for a moment: −3 is bigger. The order has flipped, and they have seen it for themselves. Dividing by −2 works the same way.",
          "This is also asking back, and it doesn’t give the answer away either, but it takes only one line. The earlier questions were all about what they could already do. This one asks about the place where they can’t.",
          "So there is not much point in arguing over whether a tutor should ask back at all. The better question is: is this one aimed at the piece they are missing?",
        ],
      },
      {
        heading: "Every extra question is paid for in the student’s time",
        paragraphs: [
          "Asking back looks polite, as though the initiative had been handed to the student. But every question makes them stop, think, type out what they think, and wait for the next line.",
          "A set of college physics experiments published in 2007 compared going back and forth with a tutor against reading an explanation on your own. In one of them, the students who read were done in about an hour, while those who talked with a tutor needed two or three, mostly because they had so much to type. On the test at the end, no reliable difference showed between them [1].",
          "The same set of experiments also found when dialogue really does have the edge: when beginners were studying material written for more advanced students. Then tutoring that went back and forth worked clearly better than reading alone.",
          "Those systems are nearly twenty years old, and the results can’t simply be applied to today’s AI tutors. What I take from them is this: a conversation is worth the time when the student really lacks something it can supply. If it hasn’t found the gap, the extra time is wasted.",
        ],
      },
      {
        heading: "Where the unnecessary questions come from",
        paragraphs: [
          "I think the most common reason is a failure to predict the state the student is in.",
          "The student at the beginning had already said a lot in that first sentence. They knew to divide by −2 and knew the sign had to change. They just didn’t know why. The tutor didn’t read any of that, so all it could do was start asking from the beginning.",
          "Reading a student really is hard, and people often do it badly too. In 2004, Chi and her colleagues went back over records of one-to-one tutoring and found that the tutors could judge whether students had grasped the correct knowledge. But when a student had an understanding of their own that was different, the tutors judged it very poorly [2].",
          "Another reason lies in the rules. [“Don’t just give the answer”](just-tell-me-the-answer) is a good rule, but it easily turns into “always reply with a question.” A tutor that follows it never lets anything slip, and the student comes away with nothing.",
          "This is something to watch for when judging a tutor as well. If all you check is whether it gave the answer away, those four questions would all count as good work.",
        ],
      },
      {
        heading: "At a first meeting, nobody can guess right",
        paragraphs: [
          "To predict accurately what a student is missing, today’s few sentences are not enough.",
          "The first time someone uses a tutor, all it has to go on is the little they have said today. From that little, it may be able to see where they are stuck on this problem, but not what this person is really missing. Were negative numbers never properly learned? Do they panic at the sight of symbols? Or do they keep tripping over the same kind of problem?",
          "So I think a good tutor needs a very good memory. What it has to remember is often the small details of a conversation: they slipped on a minus sign last month too; when they say “got it,” sometimes they haven’t yet; giving them an actual number works better than explaining the theorem. Only when these fragments are put together can it work out the state they are in now, and the piece they are missing.",
          "**The right direction is to become more accurate with use: to locate the state they are in at this moment, dynamically and precisely, rather than fixing them in one state.**",
          "It is the same with teachers. A study published in 2018 analyzed data from US elementary schools and found that when students had the same teacher again in a later grade, their scores went up by a small but reliable amount [3]. The paper is called “A teacher who knows me.” There may well be more than one reason, but the direction fits what I feel.",
          "Software started doing this a long time ago as well. One programming tutor from the 1990s watched students work through exercises and kept updating its estimate: have they learned this rule or not [4]? What it kept track of then was the rules of one course. What has to be remembered today is a person.",
          "The difficulty is that this state keeps changing. What they couldn’t do last month they may be able to do today. What was clear yesterday goes wrong again today because they are tired. So every conversation has to locate them afresh. What was written down before is a clue, not a conclusion. It has to be open to change at any time, and students have to be able to see it and correct it themselves.",
          "Once a state is fixed, memory turns into [a label](arrogance-is-not-what-you-need#3): “You’re just no good at negative numbers.”",
          "If the tutor had a memory that was always being updated, those first three questions would not need asking. It would already know they can do the earlier steps, and could go straight to the piece about negative numbers.",
        ],
      },
      {
        heading: "Two checks before you ask",
        paragraphs: [
          "The method can be simple: before you ask, check two things.",
          "**First, have they already told me?** “What did you do in your first step?” The student had answered that in their very first sentence.",
          "**Second, if they answer differently, will I do anything differently?** If I am going to say the same thing whatever they reply, there is no need to ask. Just say it.",
          "The education scholar Dylan Wiliam describes a kind of classroom question he calls a hinge question, a question at the turning point: it is asked in the middle of a lesson, every student has to answer, and the teacher decides from the answers whether to move on or go back over it again [5]. Questions like this are useful because the answer changes the next step.",
          "Look again at the question about 3 and 5. If they say “−3 is bigger,” we can go straight back to −2x < 6. If they say “−5 is bigger,” they aren’t yet clear about the size of negative numbers, and we need to look at a number line first. Two answers lead to two different next steps. A question like that is worth asking.",
        ],
      },
      {
        heading: "When you can’t tell, give one small step first",
        paragraphs: [
          "At a first meeting, or when there are no clues in its memory yet, a tutor really doesn’t know what the student is missing.",
          "Of course it can ask then. But it is best to ask only one question, and to make it easy to answer:",
          "> “Are you not sure what to divide by, or is it that you don’t see why the sign changes?”",
          "Or it can do the reverse: give one small step first, and see whether they can take it from there:",
          "> “When you multiply or divide both sides by a negative number, the order flips. For example, 3 < 5, but −3 > −5.”",
          "If they say, “Oh, I get it,” let them try one, and if they can do it, move on. If they ask, “Why does it flip?”, the piece they are missing has come into view. Giving a small step is also a way of asking, and it is the tutor who gives first.",
          "A good question makes you feel that the other person has understood where you are stuck. Being asked like that doesn’t hurt at all.",
        ],
      },
    ],
  },
  zh: {
    title: "别再反问我了",
    dek: "一个问题问得好不好，要看它有没有碰到我缺的那一块。",
    description: "反问本身不难受，难受的是问了很久，也没碰到我缺的那一块。多余的问题是怎么来的？好的 Tutor 又该怎样越用越准？",
    boundary: "本文是观点文章，不是 TutorBench 的评测结果。文中的对话是为了说明而写的例子，不是某个产品的真实回复。",
    intro: [
      "一个学生问 Tutor：",
      "> “解 −2x < 6，两边除以 −2，为什么小于号要变成大于号？”",
      "Tutor 说：",
      "> “好问题！你先说说，不等式是什么意思？”",
      "> “就是比大小。”",
      "> “很好。那你第一步做了什么？”",
      "> “两边除以 −2。”",
      "> “为什么要除以 −2 呢？”",
      "> “为了把 x 单独留下来。”",
      "> “非常好！那你觉得，符号为什么会变？”",
      "可他一开始问的就是这个。",
      "四个问题过去了，前三个他都答对了，答的全是自己早就会的东西。时间花了不少，他想知道的那一点，还是不知道。",
      "被这样反问，我会很难受。但我不觉得反问本身有错。**难受的是问了这么久，我缺的那一块还是没有来。**",
    ],
    sections: [
      {
        heading: "换一个问题，就不难受了",
        paragraphs: [
          "同一个学生，同一道题，也可以这样问：",
          "> “3 比 5 小。两边都乘 −1，变成 −3 和 −5，现在哪个大？”",
          "学生想一下，−3 大。大小的顺序翻过来了，他自己就看见了。除以 −2 也是同一个道理。",
          "这也是反问，也没有把答案直接说出来，可它只用了一句。前面那几个问题，问的都是他已经会的；这个问题，问在他不会的地方。",
          "所以，争论“该不该反问”意义不大。更该问的是：这个问题，是冲着他缺的那一块去的吗？",
        ],
      },
      {
        heading: "每多问一句，花的是学生的时间",
        paragraphs: [
          "反问看起来很客气，好像把主动权交给了学生。但每一个问题，都要学生停下来想，把想法打成字，再等下一句。",
          "2007 年发表的一组大学物理实验，比较了和 Tutor 一问一答，与自己读讲解文字。其中一个实验里，读文字的学生大约一小时就学完了，和 Tutor 对话的学生要两三个小时，主要是因为要打很多字。最后测验，两边的成绩没有看出可靠的差别〔资料1〕。",
          "同一组实验也找到了对话真正占优势的时候：初学者去学写给更高水平学生的内容，这时候有来有回的辅导，效果明显好过自己读。",
          "那是近二十年前的系统，不能直接套到今天的 AI Tutor 上。我从里面读到的是：对话值得花时间，前提是学生真的缺它能补上的东西。没找准缺口，多花的时间就白花了。",
        ],
      },
      {
        heading: "多余的问题是怎么来的",
        paragraphs: [
          "我觉得最常见的原因，是没有预测好学生的状态。",
          "开头那个学生，第一句话里已经说了很多。他知道要除以 −2，也知道符号要变，只是不知道为什么。Tutor 没有读出这些，就只好从头问起。",
          "读懂一个学生确实很难，人也常常做不好。2004 年，Chi 和同事重新分析了一对一辅导的记录，发现辅导者能判断学生有没有掌握正确的知识；可当学生心里有一套自己的、不一样的理解时，他们判断得很差〔资料2〕。",
          "还有一个原因出在规矩上。[“不要直接给答案”](just-tell-me-the-answer)是一条好规矩，可它很容易变成“永远回一个问题”。照着做的 Tutor，每一句都没有说漏嘴，学生却什么也没有得到。",
          "评价一个 Tutor 的时候，也要小心这一点。如果只检查它有没有说出答案，那四个问题就全都算好表现了。",
        ],
      },
      {
        heading: "第一次见面，谁都猜不准",
        paragraphs: [
          "要预测准一个学生缺什么，光靠今天这几句话是不够的。",
          "一个人第一次用某个 Tutor，能给它的信息只有今天说的那一点点。凭这一点点，它也许看得出这道题卡在哪里，却看不出这个人到底缺什么：是负数没学扎实，是一看到符号就慌，还是总在同一类题上摔倒？",
          "所以我觉得，好的 Tutor 需要非常好的记忆。它要记住的，常常是对话里的一些细枝末节：他上个月也在负号上错过；他说“懂了”的时候，有时其实还没懂；给他举一个具体的数，比讲定理更管用。这些碎片放在一起，才推得出他现在的状态，和他缺的那一块。",
          "**正确的方向应该是越用越准：动态地、精准地定位他此刻的状态，而不是把他固定在一种状态里。**",
          "老师也是这样。2018 年的一项研究分析了美国小学的数据，发现学生升上去以后再遇到同一位老师，成绩会有小幅但可靠的提高〔资料3〕。论文的名字就叫“一位了解我的老师”。原因未必只有一个，但方向和我的感觉一致。",
          "软件也很早就开始做这件事了。上世纪 90 年代的一种编程辅导软件，会一边看学生做题，一边更新自己的估计：这条规则，他学会了没有〔资料4〕。那时记的是一门课里的一条条规则，今天要记的是一个人。",
          "难就难在，这个状态一直在变。他上个月不会的，今天可能已经会了；昨天还很清楚的，今天累了，又会出错。所以每一次对话，都要重新定位一次。以前记下来的东西是线索，不是结论，要随时准备改，也要让学生自己看得到、改得了。",
          "状态一旦被固定下来，记忆就变成了[一张标签](arrogance-is-not-what-you-need#3)：“你就是负数不行。”",
          "如果 Tutor 有一份随时更新的记忆，开头那三个问题就不用问了。它早就知道他会做前面的步骤，可以直接去碰负数那一块。",
        ],
      },
      {
        heading: "问之前，先过两关",
        paragraphs: [
          "办法可以很简单，问之前先检查两件事。",
          "**第一，他是不是已经告诉我了？** “你第一步做了什么？”这个问题，学生在第一句话里就答过了。",
          "**第二，他答得不一样，我会不会做得不一样？** 如果不管他怎么回答，我接下来要说的都是同一段话，那就不用问，直接说。",
          "教育学者 Dylan Wiliam 讲过一种课堂提问，叫 hinge question，可以理解成“转折处的问题”：在一节课的中间问，每个学生都要回答，老师根据回答决定是往下讲，还是回头再讲一遍〔资料5〕。这种问题有用，是因为答案会改变下一步。",
          "再看 3 和 5 的那个问题。他答“−3 大”，就可以马上回到 −2x < 6。他答“−5 大”，说明负数的大小还没弄清，要先去看数轴。两种回答，通向两个不同的下一步。这样的问题值得问。",
        ],
      },
      {
        heading: "猜不准的时候，先给一小步",
        paragraphs: [
          "第一次见面，或者记忆里还没有线索的时候，Tutor 是真的不知道学生缺什么。",
          "这时候当然可以问，但最好只问一个，而且要让他容易回答：",
          "> “你是不确定该除以几，还是不明白符号为什么会变？”",
          "也可以反过来，先给一小步，看他接不接得住：",
          "> “两边乘或除以一个负数，大小的顺序会翻过来。比如 3 < 5，可是 −3 > −5。”",
          "如果他说“哦，懂了”，再让他试一道，会做就可以往下走。如果他问“为什么会翻过来”，他缺的那一块就露出来了。给一小步，也是一种提问，而且先付出的是 Tutor。",
          "一个好问题会让人觉得，对方听懂了我卡在哪里。被这样问，一点也不难受。",
        ],
      },
    ],
  },
  sources: [
    {
      en: "VanLehn, Graesser, Jackson, Jordan, Olney & Rosé (2007), Cognitive Science 31(1), 3–62: When are tutorial dialogues more effective than reading?",
      zh: "VanLehn、Graesser、Jackson、Jordan、Olney & Rosé（2007），《认知科学》31(1)，3–62：When Are Tutorial Dialogues More Effective Than Reading?（辅导对话什么时候比阅读更有效？）",
      url: "https://doi.org/10.1080/03640210709336984",
    },
    {
      en: "Chi, Siler & Jeong (2004), Cognition and Instruction 22(3), 363–387: Can tutors monitor students’ understanding accurately?",
      zh: "Chi、Siler & Jeong（2004），《认知与教学》22(3)，363–387：Can Tutors Monitor Students’ Understanding Accurately?（辅导者能准确掌握学生的理解吗？）",
      url: "https://doi.org/10.1207/s1532690xci2203_4",
    },
    {
      en: "Hill & Jones (2018), Economics of Education Review 64, 1–12: A teacher who knows me: The academic benefits of repeat student-teacher matches",
      zh: "Hill & Jones（2018），《教育经济学评论》64，1–12：A Teacher Who Knows Me（一位了解我的老师：再次遇到同一位老师的学业收益）",
      url: "https://doi.org/10.1016/j.econedurev.2018.03.004",
    },
    {
      en: "Corbett & Anderson (1994), User Modeling and User-Adapted Interaction 4, 253–278: Knowledge tracing: Modeling the acquisition of procedural knowledge",
      zh: "Corbett & Anderson（1994），User Modeling and User-Adapted Interaction 4，253–278：Knowledge Tracing（知识追踪：为程序性知识的习得建模）",
      url: "https://doi.org/10.1007/BF01099821",
    },
    {
      en: "Wiliam (2015), Educational Leadership 73(1): Designing great hinge questions",
      zh: "Wiliam（2015），Educational Leadership 73(1)：Designing Great Hinge Questions（设计好的转折问题）",
      url: "https://ascd.org/el/articles/designing-great-hinge-questions",
    },
  ],
};
