---
layout: post
id: "2021-10-19-programming-with-functions-9-try-laws-and-for-comprehensions"
title: "Programming with Functions #9: Try, for-comprehension, and monadic laws"
date: "2021-10-19"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

![](/assets/posts/programming-with-functions-9-try-laws-and-for-comprehensions/programming_with_functions_9_1.png)

- [Twitter](https://twitter.com/makingthematrix)
- [Medium](https://makingthematrix.medium.com/4d04c4b77ed7?source=friends_link\&sk=c2565d51729300dd11e25bb822e1baeb)
- [YouTube](https://youtu.be/iq8sTiYc5qM)

## Try

In [the previous entry](/blog/programming-with-functions-8-that-dreaded-word/) we talked about `Option` and `Either` and how we can use them to avoid throwing exceptions. But much more often than throwing exceptions, we receive them from third-party libraries and try to handle them with `try/catch` clauses. And sometimes we rethrow them — which is something we try to avoid here, so you may think that using `Either` for those cases might make sense.

```scala
def foo(data: Data): Either[Throwable, Result] = 
  try {
    val res: Result = javaLib.getSomethingOrThrowException(data)
    Right(res)
  } catch {
    case NonFatal(err) => Left(err)
  }
```

Exceptions are so common on the JVM that in Scala we have a special construct to help us. It’s simply called `Try`, and you can think of it as a functional version of a `try/catch` clause. If we decide to use it, the code above will look like this:

```scala
def foo(data: Data): Try[Result] =
  Try(javaLib.getSomethingOrThrowException(data))
```

`Try[Result]` is not very different from `Either[Throwable, Result]`. We can think of `Try` as a more specialized version of `Either`, even better suited for handling errors, but only errors coming from the JVM. It’s like a necessary evil: we shouldn’t need it, because there shouldn’t be exceptions at all, but we don’t live in an ideal functional world, exceptions are everywhere, and because of that we use `Try`. Just as `Either` has the `Right` subclass for successful computations and `Left` for errors, `Try` has `Success` and `Failure`. The subclass `Success[T]` contains the result of successful computation, while `Failure` contains the exception that was thrown instead. Just as with `Either`, `Try` enables us to use `flatMap` to chain calls to functions which can throw exceptions. We also have access to `map`, `foreach`, `filter`, and so on. All those methods work under the condition that the result of the original computation is successful — if the computation ends up throwing an exception, they will do nothing. For that, we have two other methods: `recover`, and `recoverWith`.

```scala
case class Result(text: String)

val t: Try[Result] =
  Try(javaLib.getSomethingOrThrowException(data))

t.recover {
  case ex: IOException => defaultResult
}

t.recoverWith {
  case ex: IOException =>
    if (ignoreErrors) Success(defaultResult) 
    else Failure(ex)  
}
```

They both replace the catch clause in `try/catch`, but they both work a bit differently. Use `recover` when you’re sure that for some exceptions your code should return a successful result. `recover` takes a partial function as its argument: that partial function should produce a result which recover will wrap in a `Success`. For all other types of exceptions, unsupported by the partial function, the result will still be a `Failure`. `recoverWith` allows for more flexibility: it accepts a partial function which alone can decide if its result should be a `Success` or a `Failure`. You can imagine that `recover` is `map` for exceptions, mapping them to results, which are then wrapped in successful tries, while `recoverWith` is flatMap — it flat-maps exceptions to successful or failed tries. On the other hand, if you don’t care about errors at all, and you only want to get the valid result from a method which can throw an exception, you can turn a `Try` to an `Option`:

```scala
Try(javaLib.getSomethingOrThrowException(data)).toOption
```

In short: Use `Try` instead of `try/catch`.

## For-comprehensions

In all three cases above — `Option`, `Either`, and `Try` — as well as in case of other constructs (collections, futures, event streams…) we can use flatMaps to chain together several functions that take some arguments and produce the construct of the same kind. I gave an example of it in the previous video, but only a very trivial one: three functions, each taking one argument, produced by a function before, and producing a result which is used as the argument in the function after them.

```scala
val result = foo(t).flatMap(bar).flatMap(boo)
```

This looks very clean and nice, but in reality, those flatMaps can become much more complicated. There can be flatMaps nested in flatMaps, we may need to perform some operations in-between them, and we may need to use results of more than one function as arguments. Here’s a more real-life example:

```scala
val res = client.getTeamMembers(teamId).flatMap { members =>
  storage.getUserData(members.map(_.userId)).flatMap { users =>
    log(s”members: $members, users: $users”)
    system.getPriorityLevels(teamId).flatMap {
      case levels if levels.size > 1 =>
        doSomeStuffOrFail(members, users, levels)
      case _ =>
        doSomeOtherStuffOrFail(members, users)
    }
  }
}
```

Kinda ugly, right? Each call requires a new level of nesting. There is always a way to un-nest flatMaps and turn them into a chain, but it would probably make the code even less readable. But what else can we do? Scala provides us with syntactic sugar which helps a lot in this exact situation: `for/yield`, also known as **for-comprehensions**. Haskell also implements something similar, the “do” notation. In Scala it looks like this:

```scala
val res = for {
  members <- client.getTeamMembers(teamId)
  users   <- storage.getUserData(members.map(_.userId))
  _       =  log(s”members: $members, users: $users”)
  levels  <- system.getPriorityLevels(teamId)
} yield
  if (levels.size > 1) 
    doSomeStuffOrFail(members, users, levels)
  else 
    doSomeOtherStuffOrFail(members, users)
```

Much better now.

Each “left arrow” line inside `for/yield` stands for a new `flatMap` giving a successful result. If a `flatMap` is successful, we go one line down, that is, to the next `flatMap`. If it fails, all consecutive rows are skipped, together with the one following yield, and the whole for-comprehension returns the failure.

[![](/assets/posts/programming-with-functions-9-try-laws-and-for-comprehensions/programming_with_functions_9_2.png)](/assets/posts/programming-with-functions-9-try-laws-and-for-comprehensions/programming_with_functions_9_2.png)

## The monadic laws

This is possible because of a property of a monad which you don’t have to know about but I will tell you anyway: **associativity**. As I mentioned before, a monad is a concept. If a piece of code fulfills certain criteria, we call it a monad. That’s it. Among those criteria there is the “unit” method, the `flatMap` method, and also three so-called monadic laws:

1. Left identity
1. Right identity
1. Associativity

First two are fairly trivial. They are concerned with the “unit” method, that is, the constructors with which we create monads. Say, we have a function `f` which takes a value and returns a monad of another value:

```scala
def f(value: V): Monad[V]
```

**The left identity law** says that if we use the “unit” method to create a monad with a value, and then `flatMap` it with `f`, then the result should be the same as if we just call `f` with that value:

```scala
Monad(v).flatMap(f) == f(v)
```

**The right identity law** says that if we have a monad and `flatMap` it with the „unit” method, then the result should be exactly as if we didn’t do it.

```scala
val monad: Monad[V] = …
monad.flatMap(Monad(_)) == monad
```

The third law, **the law of associativity**, is a bit more complicated. Basically it says that it should be possible to un-nest every nested `flatMap` of a monad. To explain, let’s start with a simpler version of the previous example:

```scala
mA.flatMap(a =>
  mB.flatMap(b => // mA and mB are monads
    doStuff(a, b) // doStuff returns a monad
  )
)
```

In Haskell, instead of the method `flatMap` we can use the operator `>>=`. If we do, and if we are interested only in how we join together monads with flatMaps, not in what is actually do to data inside, the above code could be simplified to something like this:

```scala
mA >>= (mB >>= doStuff)
```

As you can see from the parentheses, we will first perform `doStuff` on what’s inside the `mB` monad, and only afterwards we will pass the result of that to `mA`. We go from the inside out. But here comes the law of associativity which says that it shouldn’t matter which one of the two flatMaps (or `>>=`) is used first.

```scala
mA >>= (mB >>= doStuff) 
```

should give us the same result as

```scala
(mA >>= mB) >>= doStuff 
```

and that means that we can also drop the parentheses altogether and just do

```scala
mA >>= mB >>= doStuff
```

Think of it as a more generic version of what happens when we add numbers:

```scala
5 + (3 + 8) == (5 + 3) + 8 == 5 + 3 + 8
```

Not every operation obeys this rule (for example, subtraction doesn’t) but if we work on monads, their flatMap operations do. In our case, it means that the nested code:

```scala
mA.flatMap(a => 
  mB.flatMap(b => 
    doStuff(a, b)
  )
)
```

can be refactored into:

```scala
mA.flatMap { a => 
  mB.flatMap(b => Monad((a, b)))
}.flatMap { case (a, b) => 
  doStuff(a, b)
}
```

And then we can sprinkle it with syntactic sugar and get this:

```scala
for {
  a   <- mA
  b   <- mB
  res <- doStuff(a, b)
} yield res
```

In-between the “left arrow” lines we can insert standard “assignment” lines, for log statements (as above) or more often for simplifying computations and store them in intermediate values which then can be used as arguments for consecutive function calls. There’s one, or maybe two limitations, though: The first line in a for-comprehension has to be a “left arrow” line because this is how the Scala compiler figures out what kind of monad to use. After all, `Option.flatMap` requires us to return `Option`, `Either.flatMap` — `Either`, and so on. This is determined by the first line of the for-comprehension… and also it means that you have to be careful not to mix different kinds of monads in one for-comprehension. It’s very easy to do and it leads to cryptic compilation errors. But at least they’re compilation errors.

[![](/assets/posts/programming-with-functions-9-try-laws-and-for-comprehensions/programming_with_functions_9_3.png)](/assets/posts/programming-with-functions-9-try-laws-and-for-comprehensions/programming_with_functions_9_3.png)

It’s also possible to do pattern matching on data returned by the left arrow and make further actions only if certain conditions are true. For example, you may have an `Option` of `Boolean` and want to go on with the for-comprehension only if it contains `true`:

```scala
def checkSetting(setting: Setting): Option[Boolean] = ...

for { // this is a for/yield for the type Option
  ...
  true <- checkSetting(Settings.IS_RECORDING_ALLOWED)
  ...
} yield { ... }
```

The line `true <- checkSetting(Settings.IS_RECORDING_ALLOWED)` will be passed only if `checkSetting` returns `Some(true)`. If it returns `Some(false)` or `None`, the rest of the for-comprehension will be skipped.

Uff. Enough about monads.

There is one more topic only I want to cover in this series. It’s a bit on the sidelines of what Functional Programming is about, but I thought it was interesting enough to include it: **Composition over Inheritance** coming up next.

**Previous entry:** </blog/programming-with-functions-8-that-dreaded-word/>

Links:

[Try in the Scala docs](https://www.scala-lang.org/api/current/scala/Try.html)\
[More on Monads from „Rock the JVM”](https://www.youtube.com/watch?v=d-dy1x33moA)
