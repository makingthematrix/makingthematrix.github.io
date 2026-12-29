---
layout: post
id: "2021-02-09-programming-with-functions-4-the-unapply-method-and-the-newtype-pattern"
title: "Programming with Functions #4: „unapply” and the newtype pattern"
date: "2021-02-09"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

- [YouTube](https://youtu.be/83DmfRHQxfE)
- [Twitter](https://twitter.com/makingthematrix)
- [Medium](https://makingthematrix.medium.com/7584cceb3e9?source=friends_link\&sk=76a17a4f1ba7b7e895c0de0027286eef)

## The `unapply` method

You can think of the `unapply` method as the opposite of `apply`… d’oh. Say, you have that sealed trait `Cat` and its companion object. There are two apply methods defined: they take the colour of the cat (or its lack of colour, so to say) and create a cat of the given colour (or without). Since right now the colour is the only property of the cat, then with a bit of stretch of the imagination you may think of it as wrapping the cat around the colour… okay, let’s change the example and talk about squares instead.

A square is defined by the length of its side and only that:

```scala
case class Square(a: Int)
```

The case class automatically implements the apply method, so you can create a new square by writing:

```scala
val aSquare = Square(1)
```

Since there is nothing left to know about squares you may imagine that the `Square.apply` method wraps the data about the side length in a container of type `Square`. This container is there to give meaning to the data. If someone told you only that *“the length of the side is 1”* you would have the data, but you would still have to ask *“the side of what?”*. Having the additional information that we talk about a square completes the picture.

[![](/assets/posts/programming-with-functions-4-the-unapply-method-and-the-newtype-pattern/programming_with_functions_4_1.png)](/assets/posts/programming-with-functions-4-the-unapply-method-and-the-newtype-pattern/programming_with_functions_4_1.png)

The `unapply` method works the other way. It is defined in the companion object, usually takes the instance of the associated class as its only argument, and returns an option of what’s inside the instance. In the simplest case, this will be just fields of the class: one, if there is only one field in the class, and otherwise a pair, a triple, a quadruple, and so on. The `Square` case class implements the unapply method for us, but if we wanted to write our own, it would look like that:

```scala
class Square(a: Int)

object Square {
  def unapply(square: Square): Option[Int] = Some(square.a)
  def apply(a: Int): Square = new Square(a)
}
```

I also added the `apply` method so you can better see how they are basically opposites. The only thing which stands out is that the unapply method returns an `Option`. Why? Because just like `apply`, `unapply` can be used to perform more complex operations before returning the “unpacked” result, and sometimes it can turn out that the expected result doesn’t match what we get. Unfortunately, to provide an example I have to go back to cats: we can `unapply` an instance of a `RealCat` and get its colour, but we can’t do it for unreal cats, like the Cheshire one:

```scala
object Cat {
  def apply(colour: CatColour): Cat = RealCat(colour)
  def apply(): Cat = CheshireCat
 
  def unapply(cat: Cat): Option[Colour] = cat match {
    case realCat: RealCat => Some(realCat.colour)
    case _ => None
  }
}

val cat: Cat = ...
cat match {
  case Cat(colour) => println(colour)
  case _: Cat      => println("invisible")
}
```

Now, if our cat is for example a ginger cat (`RealCat(Ginger)`) we will be able to extract its colour with our shiny new `unapply` method and print it out. But for cats without colours we cannot do that — the `unapply` method has to return `None` for them, and when we use `match/case` on the cat, we will be forced to use the default case.

[![](https://makingthematrix.wordpress.com/edc06f99-9011-1149-9ef0-03a2c2f8ec2e)](https://makingthematrix.wordpress.com/edc06f99-9011-1149-9ef0-03a2c2f8ec2e)

There’s also one more interesting thing you might have noticed: nowhere in those examples the `unapply` method is called explicitly. But it’s a bit more tricky than with the apply method where we simply used `X(...)` instead of `X.apply(...)`. In the case of `unapply` the explicit call would have to look something like:

```scala
val catColour: Option[CatColour] = Cat.unapply(cat)
```

and if we are absolutely sure that the cat has a colour then we may reduce it to:

```scala
val Cat(catColour) = cat
```

You can sometimes see statements like this used as a form of data conversion. In the statement:

```scala
val B(data) = a 
```

the entity `a` on the right is of the type `A`, and the object `B` has an `unapply` method declared as:

```scala
B.unapply(a: A): Option[B]
```

which must always return `Some(data)`. (By the way, the type `B` in the returned `Option[B]` does not necessarily have to be the same type as in the object `B` in which we define `unapply`, but again, for readability purposes, it’s better if it is).

Please note that it’s never enforced in the code that the `unapply` method will return `Some`. It is possible that at some point in the future someone unaware of this assumption will “improve” `unapply` by making it return None in some cases, and then the next time we will run the application, we will have a bug.

Much more often `unapply` is left to be used implicitly by other constructs. You can see it everywhere in Scala: in `match/case`, in `map`, `flatMap`, `collect`, and so on. You can also see it in `for/yield` where it is used to declare that the execution will continue only if we successfully unwrap data at this point:

```scala
for {
  …
  cat <- ...
  Cat(colour) <- cat
  … // will be executed only if the cat has colour
} yield colour
```

It’s one of those things which is everywhere but you don’t see it until you learn to spot it.

## The newtype pattern

So, you can see now how pattern matching and type safety walk hand in hand: By carefully designing a hierarchy of (`sealed`) traits, (`case`) classes, and case objects, as well as `apply` and `unapply` methods, you can make your code more readable and let the compiler tell you about bugs which you would otherwise only find by running the application. Debugging and refactoring become easier too. If on top of that you’ll use other tips from this series of posts about functional programming, then after some time you may even realize that you like your job.

One thing that can ruin the day for you is another programmer, not as careful as you are, whose code you are forced to use. You have all those pretty hierarchies of cats and their colours, and what do you get from him? Numbers. Strings. Arrays. Tuples. Ugh. It’s almost as if they wrote in Python.

Or maybe it’s not as bad, but, commonly, different programmers use slightly different approaches and what you get from your colleague may not fit exactly into your way of thinking. Or maybe you simply want more control over your data types. For example, a password is `String`, but it’s a string which meets certain requirements: it has both uppercase and lowercase letters, numbers, special characters, is of certain length, etc. It makes sense to have a special `Password` class instead of passing passwords around as strings and just keeping in mind that they’re special.

[![](/assets/posts/programming-with-functions-4-the-unapply-method-and-the-newtype-pattern/programming_with_functions_4_4.png)](/assets/posts/programming-with-functions-4-the-unapply-method-and-the-newtype-pattern/programming_with_functions_4_4.png)

There’s one simple trick to fix this: wrap those ugly instances into pretty classes of your own. Say, you receive the class `WeirdCat` from somewhere. `WeirdCat` does not extend your `sealed trait Cat` and instead of the cat colour’s field `colour` it used the Americanized version of the word, `color`. Yet, apart from those details, it almost fits. You would like to use those ugly cats and it would be great if you didn’t have to duplicate your code because of those small differences. Here’s where the newtype pattern can be of use:

```scala
// from another module
class WeirdCat(val color: Int) // 0 - Black, 1 - White

// the wrapper over WeirdCat
case class CatInBox(private val weirdCat: WeirdCat) extends Cat {
  val colour: CatColour = weirdCat.color match {
    case 0 => Black
    case 1 => White
  }  
}

// and some changes to the companion object
object Cat {
  …
  def apply(weirdCat: WeirdCat): Cat = CatInBox(weirdCat)

  def unapply(cat: Cat): Option[Colour] = cat match {
    case realCat: RealCat   => Some(realCat.colour)
    case catInBox: CatInBox => Some(catInBox.colour)
    case CheshireCat        => None
  }
}

// and we’re good to go:
val weirdCat: WeirdCat = … // taken from another module
val cat = Cat(weirdCat)
cat match {
  case Cat(colour) => println(colour)
  case _: Cat      => println("invisible")
}
```

The weird cat will be wrapped in an instance of the class `CatInBox` which implements the `sealed trait Cat`, and the `Cat.unapply` method will be used to extract the cat’s colour as one of the subtypes of the `sealed trait CatColour` — just as if it were a regular cat.

The newtype pattern was around for a long time but recently got much more popular because of Rust. Rust tries to marry functional programming and type safety with pretty low-level hacks and quite often programmers find themselves working with primitive types and still wanting to use pattern matching on them. Newtype is a way to do it. It became so common that Rust introduced an optimization: when a `struct` has only one field, the compiler will strip away the wrapper, so no additional memory will be wasted. In Kotlin the same can be achieved with the experimental `inline class`. In Scala it’s also possible, but not in every case. You can do it by making your wrapper class extend a special superclass, `AnyVal`:

```scala
case class CatInBox(private val weirdCat: WeirdCat) extends AnyVal
```

Unfortunately it means that you’re no longer allowed to mix in the `Cat` trait:

```scala
case class CatInBox(private val weirdCat: WeirdCat) 
  extends AnyVal with Cat
// illegal inheritance; superclass AnyVal is not a subclass 
// of the superclass Object of the mixin trait Cat
```

It’s still useful, only not as much: you can for example still use `match/case` directly over `CatInBox`.

However, there is an alternative: [a `scala-newtype` library by Cary Robbins](https://github.com/estatico/scala-newtype), which tries to get around this limitation with the help of macros.

Alright. Let’s stop here for now. Next time we will talk about immutability, so var vs val, and mutable vs immutable collections. And we will also learn a bit about being lazy. If you have any questions or want to contact me for another reason, you can just leave a comment below. Or you can also [find me on Twitter](https://twitter.com/makingthematrix).
