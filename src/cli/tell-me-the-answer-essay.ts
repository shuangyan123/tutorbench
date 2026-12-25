/**
 * Journal essay "“Just Tell Me the Answer”"
 * (“直接告诉我答案”), 2026-12-25, for issue 2, "A hint, or the answer?".
 * Editorial argument, not TutorBench benchmark evidence. The Chinese is the original; the English is a
 * parallel translation with the same paragraphs, so the two languages line up one to one.
 * **…** marks emphasis; [n] (English) and 〔资料n〕 (Chinese) cite source n; [text](slug) links another
 * Journal essay, [text](slug#n) its section n; a paragraph starting with "> " is a spoken line.
 * Rendered by website/prototypes/spectrum/tools/build-journal.mjs; metadata in src/cli/blog-series.ts.
 */
export const TELL_ME_THE_ANSWER_ESSAY = {
  slug: "just-tell-me-the-answer",
  published: "2026-12-25",
  en: {
    title: "“Just Tell Me the Answer”",
    dek: "Someone one step away and someone a hundred steps away say exactly the same thing.",
    description: "Four students ask for the answer in the same words and need four different things. What an answer is worth depends on how far away you are.",
    boundary: "This is an opinion essay, not a TutorBench result. The problem about the shoes and the four students are examples written to make the point.",
    intro: [
      "When I was at school, I did my homework more slowly than other people.",
      "The quick ones finished, and then they could play games and watch videos. I was still writing, and the more I watched them the more anxious I got. In the end I no longer wanted to do the homework at all. I just wanted to copy the answers.",
      "Students today have one more way out. They can say to an AI tutor: “Just tell me the answer.”",
      "When adults hear that, their first reaction is usually no: give them the answer and they won’t learn anything.",
      "My own experience is a little more complicated. Sometimes one look at the answer and it all makes sense. Sometimes the answer is right in front of you and you might as well not have looked. The difference is how far the person looking still is from it.",
    ],
    sections: [
      {
        heading: "One line of answer, four people reading it",
        paragraphs: [
          "Take a common kind of problem: a pair of shoes costs $120 after 20 percent off. What was the original price?",
          "The answer is a single line: 120 ÷ 0.8 = 150 dollars.",
          "Suppose four students all said, “Just tell me the answer.”",
          "The first is halfway there. They multiplied 120 by 0.8 and got 96, and that looked wrong: how could the original price be lower than the sale price? They see the division sign in that line and understand at once. It is the original price times 0.8 that makes 120, so you have to divide to get back.",
          "The second doesn’t know what “20 percent off” means. They look at the same line and all that comes up is new questions. Where does 0.8 come from? Why divide?",
          "The third hasn’t written anything yet. They glanced at the problem, thought it looked a bit hard and would take a lot of thinking, and were already fed up. They read the answer and turn the page.",
          "The fourth can actually do it. But there are six more problems to go, and everyone else has already gone off to play. They copy down 150 and move on to the next one.",
          "All four said the same words and got the same answer. The first learned something, the second is more confused than before, the third still doesn’t know whether they could have done it, and the fourth just finished a little sooner.",
        ],
      },
      {
        heading: "A step or two away: one look and it clicks",
        paragraphs: [
          "When you are only a step or two away, an answer really can make everything fall into place.",
          "That’s because you have already walked the rest of the way. You know what the problem is asking, you have tried one method, and you have seen that it doesn’t work. What the answer fills in is exactly the piece you were missing.",
          "People also most want to know the answer when they have almost got it. In an experiment published in 2017, 46 college students answered general-knowledge questions. When the answer felt as if it was on the tip of their tongue, they wanted to see it 44 percent of the time; when it didn’t, only 18 percent [1]. To hold it back at that point is to shut the door at the very moment they most want to know.",
          "Still, the little while after you have looked matters too.",
          "One geometry tutoring program writes out the answer in its last hint. In 2008, researchers went through the records of students who had used it and found that those who spent longer thinking once they had seen the answer also tended to improve more [2]. There were fewer than forty students in the study, the thinking time was estimated from logs of what they did, and all it can show is that the two went together, not that thinking a little longer makes anyone improve. But it is a reminder that looking at the answer isn’t always laziness. It also depends on whether they stop to think once they have seen it.",
          "So for someone a step or two away, I’m in favor of simply giving it to them. Then ask them for one sentence: where were you stuck just now?",
        ],
      },
      {
        heading: "A hundred steps away: the answer gives too little",
        paragraphs: [
          "For someone who was lost from the very beginning, it is the other way round.",
          "We often say that handing over the answer gives too much. But for a student who never followed any of it, the answer gives far too little. **What they are missing is the hundred steps before it, and you have given them only the last one.**",
          "What makes it worse is that when they look at the answer and still don’t understand, they start to doubt themselves: I can’t even understand the answer. Am I hopeless?",
          "This is the time to go back, to a place they can still follow. Twenty percent off means you pay eight tenths of the original price. A $100 pair of shoes with 20 percent off sells for $80. Now turn it round: if a pair sells for $80, how do you get back to 100?",
          "Only once they are here can they read the line “120 ÷ 0.8”. It is slower than copying out an answer, but this stretch of the road is just what they need.",
        ],
      },
      {
        heading: "Fed up before starting: afraid of how long it will take",
        paragraphs: [
          "The first two students differ in how far they are from the answer. There is another situation that has little to do with distance: the problem looks a bit hard, you think of all the time it will take to work out, and you are fed up before you begin, so you simply don’t think about it.",
          "I have felt that way too.",
          "Feeling fed up is normal. A review published in 2024 brought together 170 studies and found that the more mental effort a task takes, the more frustrated and stressed people tend to feel [3]. So not wanting to think shouldn’t be put down to laziness straight away.",
          "But going straight to the answer at this point leaves behind a loss that is easy to miss: they never find out whether they could do it. Perhaps they were only one step away. Perhaps they were very far off. They haven’t tried, so not even they can say.",
          "“Have another good think” doesn’t help, because what they are afraid of is precisely not knowing how long the thinking will take. It is better to make the thing they have to think about smaller:",
          "> “You don’t have to finish it. Just look at one thing: is $120 the price before the discount, or after?”",
          "That takes a few seconds to answer. By the time they have answered it, they have actually started.",
          "Or agree on it beforehand: two minutes of thinking, and if nothing comes, we look at the answer together. Once you know when you can stop, starting isn’t so hard.",
        ],
      },
      {
        heading: "Just wanting to be done: what they lack is time",
        paragraphs: [
          "The last kind of student is the easiest to mistake for one with a character problem. I have been there myself.",
          "Researchers at MIT once analyzed the online homework for a college physics course to find out which problems had been copied. In their view the most direct cause of copying was time pressure: starting late, with the deadline close. Most students copied less than a tenth of their problems. The more someone copied the problems that had to be worked out in symbols, the worse they tended to do on similar problems in the exam. After the course was changed, copying fell from about 11 percent to under 3 percent [4].",
          "In my case it was because I was slow, which isn’t quite the same, but the anxiety is.",
          "Homework is handed out by the number of problems, but students pay for it in time. The same eight problems take one person half an hour and another two hours. The slow ones spend the most time, have the least left over, and have to watch the others play.",
          "Telling a student like this that “you don’t learn anything by copying” is not much use. They know. What helps more is getting some of the time back for them: of the six problems left, four are the same kind, so work one of them out properly and the rest will go quickly. The teacher who set the homework could also ask whether this student really needs to do all eight.",
        ],
      },
      {
        heading: "Give a push, but the right amount of push",
        paragraphs: [
          "Learning is a little painful most of the time. It takes longer than any kind of entertainment, and it comes with pressure from outside. But with no pressure at all, if you let me choose between studying and playing games or scrolling through videos, I would certainly choose to play.",
          "So I think learning needs a suitable amount of force. It needs someone to keep an eye on it.",
          "In an experiment published in 2018, students in an online statistics course set themselves a limit: how much time a day, at most, they would spend on distracting websites. Once they went over it, the software blocked those sites. Compared with a control group, these students spent about a quarter more time on the course and got better grades. For another group, who only received reminders, no effect was found [5]. Everyone who took part was an adult who had volunteered, so this can’t simply be carried over to schoolchildren.",
          "I think the reason is simple: a reminder is too weak. Without that one moment of being made to stop, people tune it out automatically. The group who only got reminders received 48 of them each, on average.",
          "Being blocked is different. The software didn’t actually lock them out: write down a reason, and you could still open the sites one at a time. But with that one moment in the way, people at least pause.",
          "The hard part is the word “suitable”. With nobody pushing, they may never start. Push too hard, with nothing but “hurry up and finish”, and they will go and copy. When I was anxious, copying was all I thought about.",
          "So this force should go into getting them to start: when it’s time, sit down, and think for two minutes first. Once they have started, it should turn into help.",
          "An AI tutor is no match here for a person sitting beside you, because a student can close the window at any time. The watching-over part still depends on teachers and family, and on the promises students make to themselves.",
        ],
      },
      {
        heading: "First look at how far they have got",
        paragraphs: [
          "Back to the words at the beginning. When you hear “Just tell me the answer,” first work out which of these people is speaking.",
          "The easiest way is to look at what they have already written. If there is nothing there, ask one thing: “How far have you got?”",
          "If they say, “I got 96, but that’s not right,” give them the step they are missing.",
          "If they say, “What does 20 percent off mean?”, start from 20 percent off.",
          "If they say, “I’m fed up just looking at it, I don’t want to think,” first give them [a small question](stop-answering-me-with-questions#5) they can answer in a few seconds.",
          "If they say, “I can do it, I’ve just run out of time,” help them pick out the one problem most worth doing.",
          "This goes for teachers and AI tutors alike. A tutor that only ever says “I can’t just tell you the answer” and a tutor that gives it to anyone who asks are making the same mistake: neither has looked at who is asking.",
          "If I could go back to that time and someone were willing to help me, I would want them not to rush to take the answer away, and not to rush to hand it to me either. First take a look, and see how far I have got.",
        ],
      },
    ],
  },
  zh: {
    title: "“直接告诉我答案”",
    dek: "差一步的人和差一百步的人，说的是同一句话。",
    description: "四个学生用同一句话要答案，缺的却是四样不同的东西。答案有没有用，要看你离它还有多远，也要看你是嫌烦，还是来不及。",
    boundary: "本文是观点文章，不是 TutorBench 的评测结果。鞋子那道题和四个学生，是为了说明而写的例子。",
    intro: [
      "上学的时候，我写作业比别人慢。",
      "别人做得快，做完就能去玩游戏、看视频。我还在写，越看越着急。急到后来，我不想做作业了，只想抄答案。",
      "今天的学生多了一个办法。他们可以对 AI Tutor 说：“直接告诉我答案。”",
      "听到这句话，大人的第一反应往往是不能给，给了就学不到东西。",
      "我自己的体会要复杂一点。有时候看一眼答案，瞬间就懂了；有时候答案摆在面前，看了也等于没看。差别在于，看答案的人离它还有多远。",
    ],
    sections: [
      {
        heading: "同一行答案，四个人看",
        paragraphs: [
          "拿一道常见的题来说：一双鞋打八折后卖 120 元，原价是多少？",
          "答案只有一行：120 ÷ 0.8 = 150（元）。",
          "假设有四个学生，都说了“直接告诉我答案”。",
          "第一个已经写了一半。他用 120 乘 0.8，得到 96，又觉得不对：原价怎么会比打折后还便宜？他看到那一行里的除号，马上明白了。是原价乘 0.8 等于 120，所以要倒回去除。",
          "第二个不知道“打八折”是什么意思。他看到同一行，冒出来的全是新问题：0.8 从哪里来？为什么是除？",
          "第三个还没动笔。他扫了一眼，觉得这题有点难，要想很久，心里先烦了。他看完答案，就翻过去了。",
          "第四个其实会做。只是后面还有六道题，别人都已经去玩了。他把 150 抄下来，翻到下一题。",
          "四个人说的话一样，拿到的答案也一样。第一个人学会了，第二个人更糊涂了，第三个人还是不知道自己会不会，第四个人只是早一点写完。",
        ],
      },
      {
        heading: "差一两步：看一眼就懂",
        paragraphs: [
          "只差一两步的时候，答案真的能让人一下子懂。",
          "因为前面的路他已经走过。他知道题目在问什么，试过一种办法，也看出那种办法不对。答案补上的，正好是他缺的那一块。",
          "人在快要想出来的时候，也最想知道答案。2017 年的一项实验请 46 名大学生回答常识题。觉得答案就在嘴边的时候，他们想看答案的比例是 44%；没有这种感觉的时候，只有 18%〔资料1〕。在这个时候硬拦着不给，等于在他最想知道的一刻把门关上。",
          "不过，看完之后的那一小会儿也很要紧。",
          "有一种几何辅导软件，最后一级提示会把答案直接写出来。2008 年，几位研究者分析了学生使用它的记录，发现看到答案以后想得更久的学生，进步往往也更大〔资料2〕。这项研究不到四十人，思考时间是从操作记录里估算的，它也只能说明两件事一起出现，不能证明多想一会儿就会进步。但它提醒我们，看答案不一定是偷懒，还要看他看完以后有没有停下来想。",
          "所以，对差一两步的人，我赞成直接给。给完再请他说一句：刚才卡在哪里？",
        ],
      },
      {
        heading: "差一百步：答案反而给少了",
        paragraphs: [
          "一开始就完全不懂的人，情况正好反过来。",
          "我们常说，直接给答案是给得太多。可对一个从头就没听懂的学生，答案其实给得太少。**他缺的是前面的一百步，你只给了他最后一步。**",
          "更难受的是，他看了答案还是不懂，就会怀疑自己：连答案都看不懂，我是不是没救了？",
          "这时候该往回退，退到他还听得懂的地方。八折，就是原价的十分之八。一双 100 元的鞋打八折，卖 80 元。那么倒过来，卖 80 元的鞋，原价怎么算回 100？",
          "走到这里，“120 ÷ 0.8”那一行他才读得懂。这比抄一行答案慢，但他需要的就是这段路。",
        ],
      },
      {
        heading: "还没开始就烦：他怕的是要想很久",
        paragraphs: [
          "前面两种人，差别在离答案有多远。还有一种情况，和远近没什么关系：题目看上去有点难，一想到要花很长时间去想，人就先烦了，干脆不想了。",
          "我也有过这种感觉。",
          "觉得烦很正常。2024 年的一项综述汇总了 170 项研究，发现任务越费脑子，人往往越觉得烦躁、有压力〔资料3〕。所以不想动脑，不能马上说成懒。",
          "可是这时候直接看答案，会留下一个不容易发现的损失：他始终不知道自己会不会。也许他只差一步，也许差得很远。他没有试过，连他自己也说不清。",
          "“你再好好想想”帮不上忙，因为他怕的就是不知道要想多久。不如把要想的事变小：",
          "> “先不用做完。你只看一件事：120 元是打折前的价钱，还是打折后的？”",
          "几秒钟就能答出来。答出来的时候，他其实已经开始做了。",
          "也可以先跟他说好，就想两分钟，想不出来就一起看答案。知道什么时候能停，开始就没那么难。",
        ],
      },
      {
        heading: "只想赶紧做完：他缺的是时间",
        paragraphs: [
          "最后一种学生，最容易被当成品行问题。我自己也有过这样的时候。",
          "MIT 的几位研究者分析过大学物理课的网上作业，找出哪些题是抄的。他们认为，抄作业最直接的原因是时间压力：开始得晚，截止时间又快到了。大多数学生抄的题不到一成。抄需要推导计算的题越多，考试里同类题的成绩往往越差。后来课程做了调整，抄的比例从大约 11% 降到了 3% 以下〔资料4〕。",
          "我那时是因为做得慢，和他们不完全一样，可那种着急是一样的。",
          "作业按题数布置，学生却要按时间来还。同样八道题，有人半小时写完，有人要写两个小时。慢的人花的时间最多，剩下的时间最少，还要看着别人玩。",
          "对这样的学生讲“抄答案学不到东西”，用处不大，他自己也知道。更有用的是帮他把时间省出来：剩下的六道题里，有四道是同一种，先弄懂一道，后面就快了。布置作业的老师也可以想一想，他是不是真的需要做满八道。",
        ],
      },
      {
        heading: "推一把，要推得适当",
        paragraphs: [
          "学习在大多数时候是有点痛苦的。和各种娱乐比，它更花时间，还带着外面来的压力。可要是一点压力都没有，让我在学习和玩游戏、刷视频之间选，我肯定选玩。",
          "所以我觉得，学习需要一股适当的力，需要有人监督。",
          "2018 年发表的一项实验，请一门网络统计课的学生给自己定一个时限：每天最多花多少时间在分心的网站上。超过了，软件就把网站拦住。和对照组比，这些学生花在课程上的时间多了大约四分之一，成绩也更好。另一组只会收到提醒，没有看出效果〔资料5〕。参加的都是自愿报名的成年人，不能直接套到中小学生身上。",
          "我觉得原因很简单：提醒太弱了。没有强制的那一下，人会自动把它忽略掉。只收提醒的那一组，平均每人收到了 48 次。",
          "拦住就不一样。那个软件其实拦得不算死，写个理由，还是可以把网站一个一个打开。可有了这一下，人至少会停一停。",
          "难的是“适当”两个字。没有人推，他可能一直不开始；推得太急，只催他快点做完，他就会去抄。我着急的时候，想的就是抄。",
          "所以这股力，应该用在让他开始上：到了时间就坐下来，先想两分钟。等他开始了，就该换成帮忙。",
          "AI Tutor 在这件事上，比不过坐在旁边的人，因为学生随时可以把窗口关掉。监督的那一部分，还得靠老师和家人，也靠学生跟自己定下的约定。",
        ],
      },
      {
        heading: "先看他写到了哪里",
        paragraphs: [
          "回到开头那句话。听到“直接告诉我答案”，先弄清楚说话的是哪一个人。",
          "最省事的办法是看他已经写下的东西。如果什么都没写，就问一句：“你做到哪一步了？”",
          "他说“我算出 96，可是不对”，就把差的那一步给他。",
          "他说“八折是什么”，就从八折讲起。",
          "他说“看着就烦，不想想了”，就先给他一个几秒钟能答的[小问题](stop-answering-me-with-questions#5)。",
          "他说“我会，就是来不及了”，就陪他挑出最值得做的那一道。",
          "老师和 AI Tutor 都是这样。一个永远只说“我不能直接告诉你答案”的 Tutor，和一个有问就给的 Tutor，犯的是同一个错：都没有看是谁在问。",
          "如果回到那时候，有人愿意帮我，我希望他先别急着收走答案，也别急着递给我。先看一眼，我写到了哪里。",
        ],
      },
    ],
  },
  sources: [
    {
      en: "Metcalfe, Schwartz & Bloom (2017), Cognitive Research: Principles and Implications 2, 31: The tip-of-the-tongue state and curiosity",
      zh: "Metcalfe、Schwartz & Bloom（2017），Cognitive Research: Principles and Implications 2，31：The Tip-of-the-Tongue State and Curiosity（舌尖现象与好奇心）",
      url: "https://doi.org/10.1186/s41235-017-0065-4",
    },
    {
      en: "Shih, Koedinger & Scheines (2008), Educational Data Mining 2008: A response-time model for bottom-out hints as worked examples",
      zh: "Shih、Koedinger & Scheines（2008），Educational Data Mining 2008：A Response-Time Model for Bottom-Out Hints as Worked Examples（把最后一级提示当作例题：一个反应时间模型）",
      url: "https://www.cmu.edu/dietrich/philosophy/docs/scheines/Shih_Koedinger_Scheines_2008_EDM.pdf",
    },
    {
      en: "David, Vassena & Bijleveld (2024), Psychological Bulletin 150(9), 1070–1093: The unpleasantness of thinking",
      zh: "David、Vassena & Bijleveld（2024），《心理学公报》150(9)，1070–1093：The Unpleasantness of Thinking（思考的不愉快）",
      url: "https://doi.org/10.1037/bul0000443",
    },
    {
      en: "Palazzo, Lee, Warnakulasooriya & Pritchard (2010), Physical Review Special Topics: Physics Education Research 6, 010104: Patterns, correlates, and reduction of homework copying",
      zh: "Palazzo、Lee、Warnakulasooriya & Pritchard（2010），Physical Review Special Topics: Physics Education Research 6，010104：Patterns, Correlates, and Reduction of Homework Copying（抄作业的规律、相关因素与减少办法）",
      url: "https://doi.org/10.1103/PhysRevSTPER.6.010104",
    },
    {
      en: "Patterson (2018), Journal of Economic Behavior & Organization 153, 293–321: Can behavioral tools improve online student outcomes?",
      zh: "Patterson（2018），Journal of Economic Behavior & Organization 153，293–321：Can Behavioral Tools Improve Online Student Outcomes?（行为工具能改善网课学生的结果吗？）",
      url: "https://doi.org/10.1016/j.jebo.2018.06.017",
    },
  ],
};
