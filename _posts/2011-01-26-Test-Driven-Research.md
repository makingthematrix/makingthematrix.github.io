---
layout: post
id: "2011-01-26-test-driven-research"
title: "Test Driven Research"
date: "2011-01-26"
author: "maciej-gorywoda"
published: true
category: "other"
language: "Polish"
---

[![](/assets/posts/test-driven-research/steyf.jpg)](/assets/posts/test-driven-research/steyf.jpg)Tym razem będzie trochę ogólno-programistycznie, ale jeśli – tak jak dla mnie – programowanie nie jest dla Was wyłącznie sposobem łączenia kilkuliterowych skrótów z innymi kilkuliterowymi skrótami, ale też sposobem na stworzenie czegoś interesującego, to poniższy temat być może Was zaciekawi.

W kwietniu 2010 byłem na szkoleniu z Test Driven Development, prowadzonym przez grupę Pragmatists ([http://studiopragmatists.blogspot.com](http://studiopragmatists.blogspot.com/)). Szkolenie trwało trzy dni i kosztowało dwa tysiaki, co skłoniło mnie do zastanowienia się, czy na pewno wybrałem prawidłową ścieżkę kariery. Ale przyniosło też dużo zmian w moim podejściu do programowania i w wyglądzie mojego kodu, oraz tym bardziej utwierdziło mnie w przekonaniu, że duże firmy z ich sztywnymi metodologiami są głupie. Same dobre rzeczy.

TDD (tak, wiem, że to też kilkuliterowy skrót), czyli po naszemu „programowanie w oparciu o testy” – lub „rozwój wymuszany przez testy”, jeśli już być bardzo dosłownym – to dość prosta idea. Zgodnie z TDD, gdy chcemy napisać jakiś kawałek kodu, to zaczynamy nie od niego samego, lecz od testu jednostkowego, który sprawdza jego poprawność. Tak, tak, oczywiście, już słyszę: „Jak niby testować kod, który jeszcze nie istnieje?”. To pytanie to rodzaj reakcji bezwarunkowej na powyższe stwierdzenie.

Otóż, da się. Da się, ponieważ dobrze napisany test jednostkowy to w gruncie rzeczy *use case&#x20;*– przypadek użycia danego kodu przez klienta. Wyobraźcie sobie użytkownika Waszej aplikacji, który nie klika na przyciski ze znudzonym wyrazem twarzy, ale zdziera z niej interfejs, rozrywa zębami kabelki łączące obiekty i sam zaczyna dyktować metodzie argumenty, po czym sprawdza, co zostało z niej wyplute. Albo idźcie obejrzeć „TRON” (przyda się, bo właśnie wchodzi do kin jego sequel). Test jednostkowy ma za zadanie korzystać z obiektu tak, jakby dany obiekt był na samym wierzchu aplikacji. I dlatego możemy najpierw napisać test, który zdefiniuje, jak chcemy ten obiekt wykorzystać, a potem dopiero wziąć się za jego implementację.

Po napisaniu testu bierzemy się za stworzenie samego obiektu i „kikutów” (*stubs*) jego metod, tak abyśmy byli w stanie skompilować kod. Jeśli teraz puścimy test to oczywiście wyjdzie nam, że nie przeszedł (faza czerwona). W końcu nasz obiekt jak na razie nie ma zupełnie żadnej funkcjonalności. Ale zgodnie z TDD dopiero teraz, gdy mamy już gotowy test i komplet takich pustych metod publicznych (czyli w gruncie rzeczy interfejs obiektu), bierzemy się za implementację. Po implementacji odpalamy test ponownie, i poprawiamy implementację dopóki nie przejdzie. A gdy już przejdzie (faza zielona), robimy refaktoryzację.

[![](/assets/posts/test-driven-research/redgrenrefactortight.jpg)](/assets/posts/test-driven-research/redgrenrefactortight.jpg)

Refaktoryzacja to sprzątanie. W trakcie implementacji nie próbujemy być mądrzejsi niż potrzeba, nie przewidujemy, jakie zmiany w kodzie będą potrzebne w przyszłości (choć nie do końca – do tego jeszcze wrócę). Po prostu staramy się napisać kod tak, aby testy przeszły. Gdy nam się to uda, sprzątamy po sobie. Wyszukujemy powtarzające się elementy i zamieniamy je w metody prywatne, upraszczamy, optymalizujemy, tworzymy klasy abstrakcyjne i interfejsy, i tak dalej. Po każdej zmianie puszczamy ponownie testy, by sprawdzić, czy niczego nie popsuliśmy. W ten sposób, przy dobrze napisanych testach, uzyskujemy dużą pewność, że nasz kod będzie działał tak jak powinien. Nie unikniemy w ten sposób wszystkich błędów, ale na pewno w znaczący sposób zmniejszymy ilość bugów niskiego poziomu – a równocześnie w przyszłości, gdy jakiś błąd wyjdzie na jaw, będziemy mieli poważną przesłankę za tym, że występuje on na połączeniu komponentów naszego programu, a nie wewnątrz jakiegoś algorytmu.

Po udanej refaktoryzacji wracamy do fazy czerwonej, czyli pisania testów dla kolejnej porcji funkcjonalności. I to jest chyba największa słabość TDD. Otóż, jak łatwo zauważyć, Test Driven Development jest techniką oddolną. Zakłada, że programista bardzo dobrze wie, co chce napisać i potrafi to podzielić na małe, pasujące do siebie klocki. A teraz spójrzmy w lustro i powiedzmy: „Tak, jestem takim programistą”. Hahaha. Akurat.

Najczęściej siadając do pisania programu mamy w głowie tylko jego ogólną wizję, np. „powinien pokonać ludzi, umieścić ich w przezroczystych wannach z galaretką i wykorzystywać do produkowania elektryczności”. Nie da rady tak po prostu z marszu podzielić tego na małe cegiełki, a co więcej, w trakcie pisania bardzo często zmienia nam się koncepcja („tak naprawdę chodzi nam o to, by siedzieć na ławce w parku i oglądać wschód słońca”). Potrzebujemy odgórnego projektu. Architektury. Dobrego pomysłu na interfejs użytkownika i jak ten pomysł przekłada się na leżące pod spodem warstwy biznesowe – że użyję tego brzydkiego słowa. I dopiero gdy to mamy, możemy zejść na dół i ruszyć z budową w górę przy pomocy TDD. I spotkamy się nawet nie w połowie, lecz tuż nad fundamentami. Test Driven Development służy dobremu zaprogramowaniu tych podstaw, ale bez większej wizji samo nie da rady.

Jest jednak pewna dziedzina, w której te podstawy zaprogramowane przy pomocy TDD to nie kilkanaście procent całego projektu, lecz często dużo więcej – jest to praca naukowa. Jeżeli prowadzimy badania, w których wykorzystujemy programowanie do napisania symulacji tego, co badamy, to tak naprawdę typowy interfejs użytkownika, warstwy służące do przekazywania danych pomiędzy serwerem a klientem – cała ta nadbudówka, która w przypadku sklepików internetowych i aplikacji użytkowych stanowi prawie że 100% programu – tu jest nam to prawie zbędne. Często wyniki działania programu i tak w końcu znajdą się w tabelce w Excelu, i w naszej pracy naukowej w postaci jakiegoś smutnego wykresiku – a do tego celu wystarczy, że jeden z naszych testów zaopatrzymy w dodatkową funkcję, zapisującą rezultaty w pliku tekstowym, jako *comma separated values*. Z drugiej strony, w takiej sytuacji możemy myśleć o co bardziej wysokopoziomowyh z naszych testów jako o definicjach eksperymentów, które chcemy przeprowadzić. Każda linijka staje się asercją („w sytuacji gdy stała X jest równa…”), warunkiem wstępnym („w populacji umieszczamy Y osobników o charakterystyce… „), wywołaniem eksperymentu („na populacji wykonujemy…”) i w końcu sprawdzeniem poprawności naszej hipotezy („po N pokoleń liczba osobników powinna mieścić się w przedziale…”). Do tego, zależnie od języka programowania i przyjętej konwencji, sam test możemy opatrzeć tagami i komentarzami, które w przyszłości pomogą nam szybciej przypomnieć sobie, o co w eksperymencie chodziło, i sprawniej go zmodyfikować.

No dobra, czas na przykład 🙂 Swój kod piszę w Javie 6 i przy użyciu środowiska programistycznego Eclipse. Eclipse bardzo pomaga w programowaniu w stylu TDD dzięki możliwości tworzenia stubów metod na podstawie ich wywołań, czyli np. jeśli napiszę „double value = object.getValue(index)”, gdzie index będzie typu int, to Eclipse sa mi zaproponuje stworzenie w klasie obiektu object metody „public double getValue(int index)”, która będzie zwracać jakąś domyślną wartość. Dzięki temu mogę w spokoju pisać dalej test i dopiero po skończeniu go napisać bebechy tej metody. Do tego bardzo ułatwia korzystanie z JUnit – biblioteki Javy do pisania testów jednostkowych.

**RED PHASE**

```java
@Test public void shouldCreateOutput() throws Exception { // when // sygnał na wejściu double input = 1.0; // waga pomiędzy neuronem wejściowym a ukrytym double weight21 = 0.9; // waga pomiędzy neuronem ukrytym a wyjściowym double weight32 = 0.9; // "próg" - powyżej tej wartości na wejściu neuron sygnalizuje 1.0, poniżej - 0.0 . double threshold = 0.5; // neuron wejściowy Neuron n1 = new Neuron(threshold); // neuron ukryty Neuron n2 = new Neuron(threshold); // tworzenie synapsy między n1 a n2 - sama synapsa należy do n2. n2.connectTo(n1,weight21); // neuron wyjściowy Neuron n3 = new Neuron(threshold); // tworzenie synapsy między n2 a n3 - sama synapsa należy do n3 n3.connectTo(n2,weight32); //then // ustawiamy wejście na n1 n1.setInput(input); // n1 wylicza swoje wyjście na podstawie progu // i podanego wejścia n1.run(); // n2 wylicza swoje wyjście na podstawie progu // i sygnału pobranego od n1 poprzez synapsę n2.run(); // n3 wylicza swoje wyjście na podstawie progu // i sygnału pobranego od n2 poprzez synapsę n3.run(); double output = n3.getOutput(); // check // metoda JUnit pozwalająca sprawdzić, czy obliczone wyjście n3 zgadza się z tym, co zakładamy // z dokładnością do trzeciego miejsca po przecinku. assertEquals(1.0,output,0.001); } 
```

To jest nasz przykładowy test – pierwsza rzecz, jaką piszemy. Można powiedzieć, że jest to formalny zapis naszej koncepcji: Jeśli utworzymy trzy neurony wcześniej wymyślonego przez nas typu, połączymy je w taki sposób i tak ustawimy wagi i progi, to po wrzuceniu tej wartości na wejściu i uruchomieniu po kolei neuronów, na wyjściu powinniśmy uzyskać tą wartość.

Aby test w ogóle zadziałał, nawet jeśli miałby sie nie udać, potrzebujemy jeszcze utworzyć klasę neuron i napisać w niej stuby metod. Eclipse bardzo ułatwia to zadanie, odwalając większośc pracy za nas:

```java
 public class Neuron { public Neuron(double threshold) { // TODO Auto-generated constructor stub } public void connectTo(Neuron n1, double weight21) { // TODO Auto-generated method stub } public void setInput(double input) { // TODO Auto-generated method stub } public void run() { // TODO Auto-generated method stub } public double getOutput() { // TODO Auto-generated method stub return 0.0; } } 
```

**GREEN PHASE**

Tak zaprogramowana klasa Neuron pozwoli nam na uruchomienie testu, ale test zakończy się na czerwono. Metoda getOutput() w powyższej wersji zawsze zwraca zero i assertEquals na końcu testu nie przejdzie. Aby przeszedł, musimy zaimplementować wszystkie potrzebne metody.

```java
 public class Neuron { // raz ustawiona wartość progu już nie ulegnie zmianie private final double threshold; // synapsa to po prostu para "Neuron x wartość z przedziału " private final Map<Neuron,Double> synapsesMap = new HashMap<Neuron,Double>(); private double input = 0.0; private double output = 0.0; public Neuron(double threshold) { this.threshold = threshold; } public void connectTo(Neuron n1, double weight21) { // to nie jest dobra praktyka programowania - wrócimy do tego synapsesMap.put(n1,weight21); } public void setInput(double input) { this.input = input; } public void run() { // powiększamy wejście o wartość wyjścia połączonych neuronów // * waga prowadzących do nich synaps for(Neuron n: synapsesMap.keySet()){ input += n.getOutput() * synapsesMap.get(n); } // jeśli wejście >= próg, to na wyjściu ustawiamy zero output = (input >= threshold)? 1.0:0.0; // reset wejścia input = 0.0; } public double getOutput() { return output; } } 
```

W ten sposób otrzymujemy gotową klasę Neuron, spełniającą założenia naszego testu i do tego oszczędną. Napisaliśmy tylko ten kod, który był nam potrzebny, by test zakończył się powodzeniem. I nic więcej. Programując od góry, czyli najpierw projektując klasę, a potem pisząc do niej testy i używając w innych miejscach w kodzie, często po jakimś czasie orientujemy się, że część implementacji napisaliśmy na wyrost – korzystamy z niej rzadko, albo wcale, a jej obecność powoduje, że kod jest mniej przejrzysty. W TDD takie wypadki zdarzają się dużo rzadziej.

**BLUE PHASE**

Jeśli nasz test już działa, to znak, że czas na fazę refactoringu. W fazie zielonej koncenturjemy się na napisaniu działającego kodu. Nie oglądamy się na żadne „dobre praktyki”, nie staramy się czynić kodu bardziej uniwersalnym niż jest to potrzebne. Po prostu piszemy to, co jest nam potrzebne. Taki jest priorytet. Dopiero teraz, gdy mamy już działającą klasę Neuron, możemy zrobić krok do tyłu i zastanowić się, co można w niej poprawić. Może jakieś linijki kodu poprawiają się i moglibysmy zamienić je na jedną metodę prywatną? Może rozwiązanie dla jakiegoś problemu nie jest zbyt ładne? Może jakiś fragment funcjonalności odstaje od reszty i należałoby go wydzielić do osobnej klasy?

W naszym przypadku coś takiego zdarzyło się przy implementacji synaps. Tworzenie mapy, w której kluczami są obiekty Neuron, a wartościami liczby Double nie świadczy specjalnie o geniuszu programistycznym. Poza tym być może w przyszłości chcielibyśmy uczynić synapsę czymś więcej niż tylko parą „Neuron x waga”. Dlatego fajnie byłoby już teraz uczynić ją osobnym obiektem:

```java
 public class Synapse { private final Neuron neuron; private final double weight; public Synapse(Neuron n1, double weight21) { this.neuron = n1; this.weight = weight21; } public double getSignal() { return neuron.getOutput() * weight; } } 
```

A w klasie Neuron dokonujemy odpowiednich zmian:

```java
 private final Collection<Synapse> synapses = new ArrayList<Synapse>(); public void connectTo(Neuron n1, double weight21) { // teraz lepiej :) synapses.add(new Synapse(n1,weight21)); } public void run() { for(Synapse s: synapses){ input += s.getSignal(); } output = (input >= threshold)? 1.0:0.0; input = 0.0; } 
```

Zapewne coś by się jeszcze znalazło do powiedzenia o TDD, ale myślę, że na razie starczy. Odsyłam do Wikipedii i na kursy, takie jak ten prowadzony przez grupę Pragmatists.
