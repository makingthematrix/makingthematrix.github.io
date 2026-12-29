---
layout: post
id: "2021-03-23-programming-with-functions-6-thread-safety"
title: "Programming with Functions #6 — Thread safety"
date: "2021-03-23"
author: "maciej-gorywoda"
published: true
category: "programming"
language: "English"
---

![](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_1-1.png)

- [Twitter](https://twitter.com/makingthematrix)
- [Medium](https://makingthematrix.medium.com/7a5e1b361c8e?source=friends_link\&sk=4886e94efdd463a71b83adbdeb88aaf7)
- [YouTube](https://youtu.be/4kvZR3jgcds)

The simple answer to how immutability helps with thread safety is — basically the same as with laziness. If data does not change it means that any number of threads can access it at any moment and they don’t mess with each other. But of course, the whole point of running a program is that we want to do something with data, not just read it. Data on which the program operates has to be mutated at some point in time, and so if the program runs on two or more threads, those threads can access the data and get different results. There is no silver bullet here. Functional Programming will not save you from all bugs originating from shared access to mutable data. But it will help with it.

As an example, let’s discuss something I see a lot when working on the Android platform. Displaying elements — rows of buttons with titles on them, tiles with pictures, etc. — is done through “adapters”. An adapter keeps a list of items given to it from the outside and based on data from some data source. When the data changes, the list of elements is updated and the adapter is prompted to refresh and display elements created from that new list of items. A simplified version of the adapter’s code, using mutable collections, looks something like this:

```scala
import scala.collection.mutable

class DataSet {
  val items = mutable.ListBuffer[Item]()
  def onClick(itemIndex: Int): Unit = 
    doStuffOnItem(items(itemIndex))
}

private val dataSet = new DataSet

def updateList(newItems: List[Item]): Unit = {
  dataSet.items.clear()
  dataSet.items.appendAll(newItems)
  notifyDataSetChanged()
}

case class ButtonHolder(view: View, dataSet: DataSet)
  extends RecyclerView.ViewHolder(view) {
  override def onClick(v: View): Unit = 
    dataSet.onClick(getAdapterPosition)
}
```

We have a class, let’s say `DataSet`, which keeps a mutable `ListBuffer` of items, and then we have a method `onClick` which gets an index of the item, and then we do stuff on that item. Then we create a data set as a `val` — immutable — here. And then we have a method `updateList` which gets from the outside a new list of items, and then we change the items in the data set to those new items, and we `notifyDataSetChanged()` (that method is used by Android to refresh the screen). And then for every item, we have `case class ButtonHolder` which takes the view in which buttons are displayed, and takes the data set, and when the user clicks on the button on the screen then this `onClick` method is called, and that in turn calls `DataSet.onClick` with the `getAdapterPosition` — that is, the position of the button in the list of buttons.

[![](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_2.png)](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_2.png)

Let’s assume that the `ButtonHolder.onClick` method is called when the user clicks (or “taps” on the screen) on one of the displayed buttons. The button holder knows about its position in the adapter which corresponds to the index of the item which was used to create and display the given element. We don’t want to have a lot of logic in `ButtonHolder`, so we just call the `onClick` method in the data set, giving it the position of the button. Now, notice that the button holder gets a reference to the data set in the constructor, and then within the data set we have a `mutable.ListBuffer`.

In the common case, it works very well. The adapter receives a list of new items in the `updateList` method, the old list is cleared and its contents replaced with the new items, and then `notifyDataSetChanged()` is called — which is a method from the Android SDK that uses the items to create and display buttons. Each button is created from exactly one item, and when it is clicked we can access the corresponding item and do something.

The problem is, n`otifyDataSetChanged()` only notifies Android that the data set changed (d’oh). Android is then allowed to refresh the screen when it thinks it’s a good time to do so — not necessarily right away. So what will happen if in the meantime we register a click? We still have the old button holder on the screen. It will receive the click and then call `DataSet.onClick` with its old position. But the data in the data set is already different and that new position may point to a different item from the one we expect — or it may point to nothing at all. We can’t let it happen. And the way to do it is to replace a mutable collection in a data set assigned to a `val` with an immutable one in a data set assigned to a `var`.

```scala
case class DataSet(items: List[Item] = Nil) {
  def onClick(itemIndex: Int): Unit = 
    doStuffOnItem(items(itemIndex))
}

private var dataSet = DataSet

def updateList(newItems: List[Item]): Unit = {
  dataSet = DataSet(newItems)
  notifyDataSetChanged()
}

case class ButtonHolder(view: View) extends RecyclerView.ViewHolder(view) {
  private var dataSet = Option.empty[DataSet]

  def bind(dataSet: DataSet): Unit = 
    this.dataSet = Some(dataSet)
  
  override def onClick(v: View): Unit = 
    dataSet.foreach(_.onClick(getAdapterPosition))
}
```

So now we have again case class `DataSet` that takes a list of items. Then we have the `onClick` method, very similar to the one before. And we have a data set which is a var here, and in the `updateList` — when we take the list of new items – we replace that data set with a new data set which contains the new items. And then we call `notifyDataSetChanged()`. And in `case class ButtonHolder` we now have a `var dataSet` and we bind it to — bind is also a method that is used by Android — and then we have the onClick method which calls the `DataSet.onClick` method, given that the data set is already “bound” to the button holder.

[![](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_3.png)](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_3.png)

Now, when a button holder receives a click and passes it to `DataSet.onClick` with its position, we can be sure that we will operate on the same data set which was used to create the button. The list of items remains unchanged until Android actually decides to refresh everything and then it will use the bind method to replace the data set — but at this point, also the position of the button in the adapter will change or the whole button will be recreated.

Note that it doesn’t solve all our problems (after all, we are not in the happy top-left corner, but in the somehow “meh” top-right corner). It is possible, for example, that two threads will work on the update concurrently and one of the updates will soon be replaced by another and we may end up with inconsistency. The other thread will assume the results are as computed in it and perhaps later try to access an element which doesn’t exist. There are a number of things you can try, but it’s a fairly advanced topic and it’s outside the scope of this series.

One final hint: try to always use the original source of data. Don’t store a copy of a mutable reference in a cache — when the original one changes, your copy of it will become obsolete. Instead, keep an immutable reference to the entity which encapsulates that data and controls its changes, and access it when you need the data. One way to do it is to introduce Dependency Injection into your code. You can read more about it at [the SoftwareMill’s website](http://di-in-scala.github.io/). They also have their own DI framework, called [macwire](https://github.com/softwaremill/macwire), which we use at my work, and I’m very happy with it.

In a way, this approach indirectly promotes the idea of having a single source of truth. For each data set in the program there should be only one place where it is kept, and there should be a unified way to access it and update it. No duplication, no sneaky hacks for corner cases. Memory caches — yes, but only when done in such a way that they are invisible from the outside. If another piece of code wants to retrieve an element from the data source, it shouldn’t know or even care if the element comes from the cache or not.

[![](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_4.png)](/assets/posts/programming-with-functions-6-thread-safety/programming_with_functions_6_4.png)

Oh, and one more final final hint: Never use a mutable collection assigned to a `var`. If you feel forced to use it, it only means there’s something horribly wrong with the code.

This is all I have prepared for you about thread safety. In the next video we will talk a bit about expressions and the concept of pure functions. Thanks for watching. If you have any questions or want to contact me for another reason, you can just leave a comment below. Or you can also find me on Twitter.

See you next time.

By the way, if by any chance you’re interested in writing Scala on Android… </blog/scala-on-android/>
