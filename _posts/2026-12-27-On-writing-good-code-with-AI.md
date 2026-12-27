---
layout: post
id: "2026-12-27-on-writing-good-code-with-ai"
title: "On writing good code with AI"
date: "2026-12-27"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

# On writing good code with AI

**or how I've read the books and followed the instructions**

On social media groups about AI agents, we constantly see questions about which LLM is the best for programming, asked without context, as if it were a simple question that requires only finding one right metric and seeing what is on top. In response, people usually point to their favorite models or to benchmarks that necessarily show only [a small part of a bigger picture](https://arxiv.org/html/2608.13566): how good a given model is at solving this or that set of coding tasks. At the same time, when asked what they actually work on, they often give only vague answers. The reason why is interesting on its own, but here it only highlights a problem: we talk past each other. We live now in a moment when the old methodologies no longer fit and [new ones are still only slowly emerging](https://arxiv.org/html/2606.05608v1). As a consequence, each of us works in a different way. Some of us are conservative and only slowly adopt AI as their assistants, others went full vibe-coding and have not opened an IDE for a year. And it is not even only this one spectrum. There are many different ways we use or do not use AI for programming, research, CI/CD, with different programming languages and tech stacks, in combination with an IDE or not, and so on. There is no single dimension along which one LLM can be called better or worse than another.

In this article, I want to show you an example of a fairly advanced coding project where a new feature is implemented with the help of AI. If you browse through social media wondering what those people talk about when they talk about software development with AI, this might be the right place for you to get an idea or at least learn about one of the possible approaches. Of course, it is not the only one. It might not even be a good one in your situation. I believe it works very well for implementing complex features in bigger projects, but if, for example, you are only starting a new project or your work is basically copy-and-paste with extra steps, then something else might work better. In fact, I developed the blog site you are on right now in a much more lenient way, in [ThinkRail](https://thinkrail.ai), with Markdown docs and prompts.

So, hello there. I am a software developer and a developer advocate with an MSc in artificial neural networks and some 20 years of professional experience. In my free time, I am working on a hobby project: an implementation of [the Actor model](https://en.wikipedia.org/wiki/Actor_model) from scratch, as an important part of [a larger event streaming library](https://github.com/makingthematrix/signals3). But for this article, it does not really matter what the project is about. What matters is that it is far from being trivial while at the same time a new feature I want to add to it is still pretty much self-contained, i.e., I do not need you to know much about the code it is built on top of. Thanks to this, I can walk you through the whole process of designing and implementing it in the hope that I will not bore you to death.

Oh, and tl;dr: The best LLM for programming is one that is cheap. Thank you for coming to my TED talk.

Still with me? Okay. Let us go.

![Eating a pain au chocolat](/assets/posts/on-writing-good-code-with-ai/bug_found.jpg)

* #### Tech stack

  - **LLM**: [Mistral 5 Flash](https://mistral.ai/news/mistral-5/) and Mistral-hosted [GLM 5.4](https://docs.mistral.ai/models/zai-glm-5-4) as a reviewer (details below)
  - **IDE / harness / CLI**: [Mistral Vibe](https://mistral.ai/products/vibe/) + [IntelliJ IDEA with Scala Plugin](https://jetbrains.com/scala) for manual coding
  - **Subscription**: Mistral Pro, EUR 18.44 (approx. $20) per month, including VAT (Polish pricing)
  - **Skills and tools**: a small custom set, made for testing, versioning, and Spec-Driven Development
  - **Programming language**: [Scala 3.9](https://www.scala-lang.org/)

#### Q&A

* **Why Mistral?** It is European, which in my European mind means [better privacy](https://superkind.ai/blog/mistral-gdpr), better support for EU industry, and being more ethical than the other big players. I admit their models are not on par with current frontier models from Anthropic and OpenAI, but they are good enough for what I do and they are cheap as potatoes. More on this later.
* **Why IntelliJ IDEA?** Because I actually touched the code while implementing this new feature. Barbaric, I know.
* **What is Spec-Driven Development?** I am delighted you asked! It is [an old idea](https://specdriven.com/origins), created around the time of other Agile ideas such as Test-Driven Development, Pair Programming, Agile Manifesto, and so on, that emphasizes the importance of well-written and up-to-date documentation. Nowadays it sees a renaissance because it turns out documentation is of great help to LLMs: they are basically made to read docs and produce code based on that. I wrote a [short blog post about it some time ago](https://thinkrail.ai/blog/thinkrail-sdd/), when I worked for ThinkRail, an agentic IDE with support for SDD. ThinkRail is also where I got the SDD tools I am using in this project.
* **So why Mistral Vibe instead of ThinkRail?** Recently Mistral decided to promote their own software over third-party apps. It is understandable, and I am not going to fight it, but I am a bit disappointed. I still use ThinkRail for many tasks, though.
* **Why Scala?** Scala has been my language of choice for a long time now. I believe it is one of the best programming languages out there. It has got a mature ecosystem, while Java interoperability means that if something is missing natively, I can surely find it among a bazillion of Java libraries. But what is even more important, Scala features (1) [first-class support for Functional Programming](https://docs.scala-lang.org/scala3/book/taste-functions.html), (2) [an advanced type system](https://docs.scala-lang.org/tour/tour-of-scala.html), and (3) [a compiler that will tell you in detail how you messed up](https://docs.scala-lang.org/scala3/reference/error-codes/index.html). Together with (4) Spec-Driven Development and (5) a very generous number of tests in the projects, these five keep the AI agent on track.

#### The new feature: Persistence

Persistence is a crucial feature of the Actor architecture, needed for the ability to shut down and restart the system (or a single actor) with exactly the same state. It is also important for the ability of shutting down a malfunctioning actor and restarting it, keeping the system healthy.

In short, an actor consists of (1) a queue of messages received from outside, (2) internal logic (a function) used to handle these messages and send responses (that is, other messages), and (3) internal state that may change as a result of handling the aforementioned messages. To persist them, I needed to serialize them, i.e., create a text or binary representation of them (text in this case) that can be stored in a file and then, based on that representation, the actor can be reconstructed. Some parts of (3), the internal state, are numbers and strings, and these can be serialized easily, but other parts are more complex than that. For example, it is not so straightforward to serialize a function (which is a piece of code, not just some data). Another complication is that both messages and a significant portion of internal state are of custom types, `Msg` and `State`, respectively. I, the author of the feature, do not know what they are. It is the job of the programmer who will use my code to define those types; therefore, it is also their job to tell me how to serialize and deserialize them. I needed to incorporate that custom serializing into my own serialization logic.

#### Preparations

Herodotus wrote that ancient Persians had a curious way of coming up with ideas: they discussed the problem and possible solutions first sober, then drunk, then on the next day, sober again (and probably hungover). I do not recommend that you follow that procedure to the letter, but starting your work on a feature with brainstorming is definitely a good approach. Use it. There are skills for that.

Better yet, if the feature you want to implement is more complex than you are comfortable with, start with doing research. Use the web app of your AI provider and ask for scientific articles, good-quality blog posts, and YouTube tutorials. Take some time to read and watch them. It is even more important if you are at the beginning of writing your project. In my case, I was able to use other features in the project as templates: for example, some parts of the persistence logic are similar to how the logger works. Following the same pattern made that part of persistence easier to implement and made the code more consistent across the project.

Also, I would ask you to read more about Spec-Driven Development ([this article](https://arxiv.org/html/2602.00180v1), at the very least). To implement this feature, I followed something that could be called SDD-lite: the documentation was largely contained in one file called [Persistence.md](https://github.com/makingthematrix/signals3/blob/main/src/main/scala/io/github/makingthematrix/signals3/actors/Persistence.md) and consisted of the initial description of the feature, written by me, and then developed together by me and the AI agent. [Here is what I came up with](https://github.com/makingthematrix/signals3/blob/e1f4b7781c7dfca987198ae341685916ab38ab52/src/main/scala/io/github/makingthematrix/signals3/actors/Persistence.md). You can compare it with the current version of the same document, linked above.

And one more note about skills. You do not need to hunt for them online. Some universal skills, like those for SDD and brainstorming, are easy to find and copy, but for anything more specialized I would rather suggest that you use your AI agent to write them. After all, a skill is just a Markdown document describing how to use some scripts or adding some context to the prompt. It is actually better if they are hand-crafted specifically for your project.

#### Brainstorming

What followed was a discussion with the AI agent (Mistral Vibe CLI + Mistral 5 Flash with reasoning set to max). We simplified my initial idea a little bit, listed what needed to be serialized, and identified that one important field of the `Actor` trait had yet no means to be serialized: a "heartbeat strategy", that is, logic which told the actor how often it should check for new messages and process them. Notes about the heartbeats, how to handle `Msg` and `State`, the list of other fields that needed to be serialized and deserialized, as well as how to handle errors, were added to [Persistence.md](https://github.com/makingthematrix/signals3/blob/265554d2f6bd73c40dbdf342c984556cd41dbce1/src/main/scala/io/github/makingthematrix/signals3/actors/Persistence.md).

Also, we discussed the scope of the feature and, as a result, a paragraph "**Planned for v2**" was created. The current scope, **v1**, focused on the persistence of a single actor. While working on it, it had become increasingly evident that persisting a whole actor system (a network of actors communicating with one another) would require more than just persisting all the actors one after another. I had known it from the start but chose not to trouble myself with it until the right moment, and just kept track of new ideas and anticipated issues. I recommend this approach. It helps us avoid getting overwhelmed by the scope of our work.

#### The to-do list

Based on the improved description from the last step, Mistral produced [a detailed to-do list](https://github.com/makingthematrix/signals3/blob/a085e5bb8afbae05d7334d7cf9aa2fe41572a271/src/main/scala/io/github/makingthematrix/signals3/actors/Persistence.md) and another list of questions for me to answer before the implementation began. I responded by [updating the document](https://github.com/makingthematrix/signals3/blob/063ea659c1a391b0a7b449d46d150f6d2a1939fb/src/main/scala/io/github/makingthematrix/signals3/actors/Persistence.md). It went like this:

- We would start with implementing a way to serialize heartbeat strategies, as this part was largely independent of the rest of the feature (I called it [**Phase 0**](https://github.com/makingthematrix/signals3/commit/c010331)).
- In [**Phase 1**](https://github.com/makingthematrix/signals3/commit/c010331), we would implement the `Persistence` object and Scala traits (equivalent to Java interfaces) `Serializer` and `Persist` that the programmer using this functionality would be supposed to implement, so that my code would know how to serialize `Msg` and `State`, and how to "persist" the serialized actor to a file and "recover" it. The main idea was that the persistence feature would not rely on any specific way to do it, keeping up with the whole project having no external dependencies outside the standard Scala library.
- In [**Phase 2**](https://github.com/makingthematrix/signals3/commit/0c9c352), we would build a way to serialize all data necessary to persist and recover an actor, on demand, through a new `ActorData` data structure. In it, all references and functions would be replaced with identifiers, which would later allow us to restore the original connections.
- In [**Phase 3**](https://github.com/makingthematrix/signals3/commit/d3a4ebf), we would give the `BaseActor` class the ability to persist automatically on close, but only if certain conditions were met.
- In [**Phase 4**](https://github.com/makingthematrix/signals3/commit/cb4417c), we would implement the recovery from `ActorData` to `BaseActor`, but only for a single actor. The identifiers of references to other, connected actors would be ignored for now (they would be implemented in **v2**).
- [**Phase 5**](https://github.com/makingthematrix/signals3/commit/9e5c6aa) would consist only of adding a test dependency: a JSON library that I would use later to implement an end-to-end test of two actors sending messages to each other, being persisted, recovered, and checked that their state was exactly as it had been just before persistence but after processing the messages. I assumed JSON would be the main format used to serialize the actor data.
- [**Phase 6**](https://github.com/makingthematrix/signals3/commit/9e5c6aa) would be about tests. Each previous phase would end with adding tests that covered the new functionality, but Mistral had decided to make a whole phase about it anyway. I left it on the to-do list, thinking that it could work as a checklist of what tests were already there and what else should be covered. This phase would end with adding the end-to-end test I described above.
- [**Phase 7**](https://github.com/makingthematrix/signals3/commit/9e5c6aa) would be about documentation, both in comments next to the code, in `Persistence.md`, and maybe in other files.

#### The reviewer

After the to-do list was ready, I set up the main AI agent for coding (Mistral 5 Flash [max]) and for reviewing (GLM 5.4 [max]). If I were to do it again, I would probably use Mistral 5 Flash for both, with the coding agent's reasoning set to [high] and the reviewer's to [max]. I am generally skeptical about using many agents for a single task, especially if it is always the same LLM in the backend, but I accept the idea of having a stronger, more expensive LLM as the reviewer. Only... [GLM 5.4 is not really stronger than Mistral 5 Flash](https://artificialanalysis.ai/models/comparisons?compare=mistral-5-0-flash%2Cglm-5-4). It is just more expensive.

![Reviewer](/assets/posts/on-writing-good-code-with-ai/reviewer.jpg)

#### The loop

In the document, you may see that each phase consists of its own sub-steps (and in fact the whole persistence feature is but one item in the big [ TODO.md](https://github.com/makingthematrix/signals3/blob/main/TODO.md) document). But also, on another level, each phase is implemented as a sequence of steps that form a loop:

1. The AI agent implements the phase.
2. The new changes are given to a reviewer (a sub-agent).
3. The review results come back and, if the reviewer requests more changes, they are done and sent for re-review, and so on.
4. This is the step where I open the IDE, review the changes, and refactor them.
5. I ask the AI agent for opinions on my changes. The agent usually finds some issues with them. We go back and forth, discussing and solving them. Sometimes the agent makes a fix, sometimes I do.
6. The agent writes tests covering the new functionality. Usually they do not find any new issues, although sometimes it may happen. Their main role, however, is to stabilize the code written in this phase for the changes made in the next ones: with the tests in place, future changes are less likely to break something in already working code.
7. It is useful to manually review the new tests as well, although it might be too much work. I reviewed and refactored all the actor tests recently, extracting common parts to utility methods. The new tests written by the AI agent after that immediately gained in quality: looking at the existing tests, the agent was able to write new ones in the same style, using the already reviewed utility methods. Thanks to that, I did not have to spend much time improving tests written for this feature.
8. When both the new production code and new tests are done, I ask the agent to analyze the work on this phase and tell me if there were obstacles that could be removed or minimized by improvements to the existing tools or by writing new ones. AI has this, sometimes frustrating, ability to always find something to improve, so it is important to actually read the report generated by such a request and agree to it only if it actually improves something.
9. Finally, the agent updates the to-do list and other docs. Sometimes refactoring changes the names of classes and fields; sometimes the implementation details become different from what the docs claim (a so-called documentation drift). It is important to keep the docs up to date, as they will be used by the agent in the next phases.
10. The last thing: /compact the session. (I also committed the new code to the git repo at this point, but as you can see in [ the git history](https://github.com/makingthematrix/signals3/commits/main/?since=2026-12-21&until=2026-12-25), I was not very consistent about it).

#### Divergence from the plan

It is important to keep in mind that nothing on the to-do list is sacred: we may have a list of phases to go through, but it does not mean that at each phase we should work only on what is described in its entry on the to-do list, and that we should only make the changes that are described. A lot of issues come up only during the work. It is natural. We need to be allowed to go back and forth, move items around, refactor code written in a previous phase, and so on. The to-do list is a roadmap, but how we actually hike is up to us.

**Example 1**: Already in **Phase 0**, Mistral came up with an interesting change to the original plan. The "heartbeat strategies" were supposed to be handled similarly to how the internal logic of actors is handled: a function is first registered under an identifier in a global registry called `Behaviors`. Then, the identifier is persisted. Then, during the recovery, we assume that the function is registered in `Behaviors` under the same identifier, so we try to get it from there using the recovered identifier. Here, however, Mistral suggested that for simpler strategies, all the information needed to recreate them can be stored in the identifier itself: the type of strategy (linear or reactive) and the interval between two "heartbeats" in milliseconds. An identifier could then look like `linear:500`, and solely based on that we could create an instance of `HeartBeatStrategy` with the right type and interval. Only more complicated strategies, which are also much more rarely used, would need actual registration. For simpler ones, the registry would not actually register anything and instead would "recover" the strategy from the identifier. I thought that was brilliant and agreed to it.

On the other hand, LLMs are notoriously... optional. I do not know if I can explain it in plain words. If left unattended, even the best LLM will produce code full of redundant variables, type parameters like `Try[Option[ActorData]]` (which meant that it was theoretically possible to successfully recover actor data from an empty file), and complicated if/else statements somewhere in the middle of a data transformation chain that could be avoided with one simple check at the beginning of it. My manual refactorings in Phases 1 through 4 mostly consisted of simplifying what Mistral produced.

**Example 2**: One such case was when Mistral wanted to use optional serializers for `Msg` and `State`. The user of my code would provide them as parameters if they wanted to persist the actor, but... maybe they did not. Maybe they wanted to create an actor that was never meant to be persisted, so why have serializers for it? Reasonable, but that optionality meant a lot of complications: the information about the existence or non-existence of the serializers would have to be passed to each actor and preserved, passed along, and so on. Instead, I am a fan of default parameters. I created a `noSerializer` that does nothing and can be used when you do not need a serializer in practice, but it is still required by the code. And then, thanks to being able to always require a serializer, I got rid of optional parameters and their checks.

#### Conclusions

It is difficult for me to say how much time I spent implementing this feature. In total, it took me 4 days, from writing the initial `Persistence.md` to marking the last item on the to-do list. That was just before Christmas, and I did it between making pierogi and walking my dog in darkness, rain, and mud (also known as the "Polish winter of 2026–27"). I made 18 commits between December 21 and 25: 15 for this feature, and 3 more for another. I worked in short bursts: on the one hand, I was able to leave Mistral working and go do something else; on the other hand, I was thinking about possible refactorings and improvements even when I was not sitting at my desk. I think it would be possible for me to do all this work within one working day, but I also believe that there is value in shelving the ideas in the background of your head, taking a break, and coming back to work on them later.

The persistence feature consists of 381 new lines of production code and 1,194 lines of new tests (78 of them), roughly 8–9% of the total size of the project on both the production and test side. This might not look like much, but Scala is a language where every line counts.

There are also new and improved tools for the AI agent, already tested in battle, and a document that describes the new feature in detail. Now, after all this work, it feels a bit as if it was created almost as a side effect, and yet it is a valuable part of the whole feature: with it, and AI, I could re-implement the whole thing from scratch. I will use it shortly to prepare for the implementation of **Persistence v2**, and later, when I finally get to writing proper documentation for the whole project.

Another big advantage is code quality. Working with AI in a tight loop is akin to pair programming. I bounce my ideas off it during brainstorming sessions. I found faults in generated code. The AI agent finds faults in mine. Every step is documented and easy to get back to, which results in a better understanding of what is happening in the new code and in new notes about what should be investigated and implemented in the future.

And of course, there is one more question left to answer: how expensive it was.

As I mentioned at the beginning, I have got a Mistral Pro subscription that costs me approx. $20 per month and will go down to $16 when I switch to a yearly subscription soon. The subscription gives me a certain quota of tokens to use per month. If I do not use them up, they are forfeited. In the course of these 4 days, I used... 3% of my quota. If I calculate correctly, outside the quota it would cost me around 6 dollars in the "pay as you go" plan, and it could be even less if I did not use GLM 5.4 as the reviewer. The reasons for it are very straightforward: 1) Mistral 5 Flash is ridiculously cheap. 2) A good set of tools, a tight loop, well-defined tasks, and the guardrails I mentioned earlier (the type system, the tests, the docs, etc.) keep the AI agent focused and minimize wasting tokens. There is no catch here. No magic prompt that stops the LLM from hallucinating, no "don't make mistakes" or "you're a senior software developer". It is all just about a methodical, professional approach and focus on the task at hand.

![I've read the books and followed the instructions](/assets/posts/on-writing-good-code-with-ai/ive_read_the_books.gif)

Happy New Year 2027,

Maciek