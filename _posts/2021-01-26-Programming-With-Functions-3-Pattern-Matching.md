---
layout: post
id: "2021-01-26-programming-with-functions-3-pattern-matching"
title: "Programming with Functions #3 — Pattern Matching"
date: "2021-01-26"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

- [YouTube](https://youtu.be/GzVpWORuVqE)
- [Twitter](https://twitter.com/makingthematrix)
- [Medium](https://makingthematrix.medium.com/64d3fba6929f?source=friends_link\&sk=484b7abb953d3b61c35ad23fb5c0bba3)

Pattern matching is one of the most important features in Scala. It’s so important that I may risk saying that it’s not “a” feature of Scala, but **the feature**. It affects every other part of the programming language to the point where it’s difficult to talk about anything in Scala without it being mentioned or used in a code example. You have already seen it — the match/case statements, the partial functions, and the destructuring of instances of case classes. For this very reason, many things I’m going to talk about here you already know, so feel welcome to just gloss over them. I want to talk about them to be sure that I don’t miss anything before I focus on the details I find the most interesting.

[![](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_1.jpg)](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_1.jpg)

## **Case classes**

One of the key concepts in early C++ was to replace the simple, crude structures of C with much more powerful classes. A struct was simply that — a data structure. A class expanded on it with methods, virtuality, the ability to inherit from other classes and to implement interfaces, and so on. In no time we had deep hierarchies of UI widgets, managers, builders, factories, and many other types of objects which were no longer really about data, but semi-autonomous parts of the application. We started to develop object-oriented design patterns and discuss if [a square is a subclass of a rectangle](https://en.wikipedia.org/wiki/Circle%E2%80%93ellipse_problem) or the other way round. In all this, for some time we forgot that sometimes data is just data. But programs are there to handle data. Without it, all those fancy managers and workers, factories and façades, have no reason to be.

By marking a class as a case class in Scala, we state that it is designed to be a data structure. The Scala compiler will put some limitations on it but it will also automatically enrich it with features that otherwise we would have to code ourselves. All fields of a case class are by default immutable and public. Instead of changing something in it, we can use the copy method and give new values as arguments for some or all of the fields — it will create a new entity with those new values for given fields and all other fields copied from the original one. ~~A&#x20;~~&#x63;ase clas&#x73;~~&#x20;cannot be a superclass of another~~ ~~but it~~ can inherit from other classes and traits. (As I learned after I finished making the video, it is actually possible to extend a case class. But a) all sources I found say it is a bad practice, b) when doing it, you will often encounter errors which hint at that creators of Scala don’t really consider it to be a feature of the language. You can find a bit moe on this subject [here](https://www.quora.com/Why-was-case-to-case-inheritance-removed-from-Scala)). A case class has an equality operator that checks the equality of underlying fields And, what’s maybe the most important, a case class has the default apply and unapply methods ready to use which means it can be used in pattern matching.

## **The `apply` method and smart constructors**

The only real superpower of the apply is that it can be called without the use of its actual name. Instead of writing `X.apply(...)` you can write `X(...)` and the compiler will know you wanted to call apply but were too lazy to write it down. Other than that, you can define apply however you want…

… but please don’t.

[![](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_2.jpg)](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_2.jpg)

I believe there is value in keeping things simple, and so I will tell you this: use the `apply` method as a constructor and only as a constructor. Don’t use overloaded constructors in the classes, use `apply`. Yes, you can define a method with this name for any purpose, and put it either in the class or in the companion object, but if you care about the readability of your code, put it only in the companion object, never in the class, and use it only as a constructor. There are a few other ways you can use apply, for example, the collections library uses it often to retrieve data from a collection which superficially looks as if Scala traded the square brackets of more traditional languages for parentheses:

```scala
val entry1 = listOfEntries(5) // listOfEntries: List[Entry]
val entry2 = listOfEntries.apply(5) // this is the same as above
```

and this use is popular enough that people understand it when they see it, but if you try to use it for something much different, you will only confuse other programmers. And yourself, in a few months.

But even when you stick to using `apply` as a constructor, you can still take advantage of the fact that it can take any arguments and return a result of any type — you can create a smart constructor. It’s still a constructor but it can do more: depending on the arguments it can return one of the subclasses or classes implementing a trait (the `apply` method can also be defined for a trait), which to the outside world will be known only as an entity of the superclass. The underlying logic is hidden.

```scala
sealed trait CatColour
sealed trait PrimaryCatColour extends CatColour
object CatColour {
  case object Black  extends PrimaryCatColour
  case object White  extends PrimaryCatColour
  case object Grey   extends PrimaryCatColour
  case object Ginger extends PrimaryCatColour
  case object Tabby  extends CatColour
  case object Calico extends CatColour

  case class Mixed(first:  PrimaryCatColour, 
                   second: PrimaryCatColour) extends CatColour 
}
```

and you create a case class which takes one of those as an argument:

```scala
case class Cat(colour: CatColour)

import CatColour._

val blackCat = Cat(Black)
val tabbyCat = Cat(Tabby)
val cowCat   = Cat(Mixed(White, Black))
```

So far so good. But one day your manager has a brilliant idea: Let’s introduce `CheshireCat` which is invisible (so no colour) and has superpowers. Obviously, some changes in the design are needed. And here a smart constructor can be of use:

```scala
sealed trait Cat
case class RealCat(colour: CatColour) extends Cat
case object CheshireCat extends Cat

object Cat {
  def apply(colour: CatColour): Cat = RealCat(colour)
  def apply(): Cat = CheshireCat
}

val blackCat    = Cat(Black)
val tabbyCat    = Cat(Tabby)
val cowCat      = Cat(Mixed(White, Black))
val cheshireCat = Cat()
```

From the point of view of the user of your code, almost nothing changed. it’s almost as if `Cat` were still a case class. The only difference is that now, somehow, you can call the `Cat.apply` method without arguments, and it will produce `CheshireCat` — which, for all practical reasons, can still be treated as a regular cat, unless we really need to look underneath.

By the way, if you’re interested in how smart constructors are used in Haskell, please take a look at this article by Mark Karpov : \[[link](https://markkarpov.com/post/smart-constructors-that-cannot-fail.html)]

## Sealed traits as enums

Okay. Sealed traits. We have already touched this subject a little, now let’s talk a bit more. Scala 2 doesn’t have enums (they will be added in Scala 3), but sealed traits can be used for basically the same purpose, and more. The sealed keyword means that all classes and objects implementing the sealed trait in question have to be defined in the same file. That in turn allows the compiler to check if a match/case over instances of the sealed trait has all possibilities covered.

Let’s expand on the example from the previous paragraph:

```scala
val cat: Cat = ...

cat match {
  case CheshireCat => println("We're all mad here")
}
```

It will work and display „`We’re all mad here`” in case the cat is the Cheshire Cat, as it should, but during the compilation you will see a warning: `match may not be exhaustive. It would fail on the following input: RealCat(_)`. It not only tells you that you missed some subtypes, but even tries to give you a hint what it is you missed — `RealCat` is the other possible subtype of the sealed trait `Cat`. It is possible that you really wanted to write a match/case which does not cover all possible subtypes, but it’s highly unlikely. It’s more possible that this is a mistake and using sealed traits is a way to prevent it from happening. Just add one more line with

```scala
case RealCat(_) => println(“meow”)
// or case _: RealCat => …
// or just case _ => …
```

and it will do the trick.

The counterpart of a sealed trait in Kotlin is a sealed class. It works almost exactly the same, only the syntax is a bit different. You may read more about it in [the official documentation](https://kotlinlang.org/docs/reference/sealed-classes.html). Moreover, [Kotlin has proper enums](https://kotlinlang.org/docs/reference/enum-classes.html) which makes for more concise syntax if you don’t need your enum to do anything non-standard (in which case sealed classes will take care of it).

[![](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_3.jpg)](/assets/posts/programming-with-functions-3-pattern-matching/programming_with_functions_3_3.jpg)

In the next video we will continue with the so-called `unapply` method, the opposite of `apply`, and the newtype pattern. Thanks for reading all this. If you have any questions or want to contact me for another reason, you can just leave a comment below. Or you can also find me on Twitter.

More reading materials:\
Smart constructors in Haskell, by Mark Karpov: <https://markkarpov.com/post/smart-constructors-that-cannot-fail.html>\
More on pattern matching, from Alvin Alexander: <https://alvinalexander.com/scala/how-to-use-pattern-matching-scala-match-case-expressions/>\
Everything You Wanted to Know About Sealed Traits, by Noel Welsh: <https://underscore.io/blog/posts/2015/06/02/everything-about-sealed.html>

See you next time.
