---
layout: post
id: "2009-10-30-planeta-malp"
title: "Planeta małp"
date: "2009-10-30"
author: "maciej-gorywoda"
published: true
category: "other"
language: "Polish"
---

Jednym z argumentów, powtarzanych przez kreacjonistów w momentach, gdy chcą popisać się swoją znajomością konstrukcji literackich takich jak przenośnia, jest stwierdzenie, że powstanie czegoś użytecznego drogą ewolucji jest jak posadzenie miliona małp przed maszynami do pisania i oczekiwanie, że z ich losowego stukania w klawisze wyjdą dzieła Szekspira. Zależnie od sytuacji argument ten przyjmuje też postać tornada na wysypisku śmieci, który składa z odpadków Boeinga 767, ale dzisiaj pozostaniemy przy małpach – a to dlatego, że dawno temu, na studiach, zajmowałem się dość podobnym tematem.

Ale najpierw kilka słów wyjaśnienia, o co tak naprawdę chodzi w ewolucji, i dlaczego w informatyce podpada ona pod dział sztucznej inteligencji.

Otóż, wbrew powszechnej opinii, w ewolucji nie chodzi o zjadanie słabszych, uciekanie przed silniejszymi i kopulowanie z całą resztą. W ewolucji chodzi o rozwiązywanie problemów. Jeżeli popatrzymy na ewolucję jak na algorytm operujący na pewnej strukturze danych, a następnie cofniemy się jeszcze o krok, by dostrzec większy obraz, wtedy zobaczymy, że populacja ewoluujących genów to nic innego jak mechanizm, który na wejściu otrzymuje pewne zagadnienie, a na wyjściu prezentuje możliwie optymalne rozwiązanie tego zagadnienia. Ewolucja jest **algorytmem optymalizującym** – to oznacza, że nie stwarza rozwiązań z niczego. Na dzień dobry potrzebuje czegoś nad czym mogłaby pracować i poprawiać metodą stopniowych zmian. W przypadku planety Ziemi problemem do rozwiązania jest „jak przeżyć w danym środowisku naturalnym”, a pierwszym modelem rozwiązania był jakiś samoreplikujący się zbiór aminokwasów, czy innego glutowatego paskudztwa. Glutowate paskudztwo pływało w ciepłej wodzie, potrafiło rozpuszczać i dzięki temu zasilać się energią ze związków chemicznych w swoim otoczeniu (w tym z innych glutowatych paskudztw), oraz, gdy nagromadziło już wystarczającą ilość odpowiednich molekuł i energii, potrafiło się powielić. Powielanie się nigdy nie było doskonałe: prowadziło do zmian w budowie gluta, co z kolei wpływało na jego możliwości przetwarzania związków chemicznych w otoczeniu. I tak właśnie zaczęła się ewolucja: gluty, które w wyniku tych zmian stały się choć trochę lepsze w zjadaniu związków chemicznych i innych glutów – innymi słowy, były bardziej optymalnym rozwiązaniem dla problemu „jak przeżyć” – zaczęły wypierać mniej optymalne gluty.

Na szczęście dla nas ewolucja organizmów biologicznych na Ziemi to tylko szczególny przypadek zastosowania bardziej ogólnego algorytmu i my żadnymi glutami zajmować się nie musimy. Wystarczy nam zapamiętać, że aby zaistniała ewolucja potrzebne są:

1. Problem przedstawiony w taki sposób, by optymalne rozwiązanie dla niego można było znaleźć poprzez stopniowe poprawki wprowadzane do mniej optymalnej wersji rozwiązania. W programowaniu ewolucyjnym środowisko uosabia tzw. „**funkcja ewaluacyjna**”, która na wejściu otrzymuje wersję rozwiązania i arbitralnie przyznaje tej wersji ocenę, np. w postaci liczby rzeczywistej od 0 („do niczego”) do 1 („dokładnie tego szukamy!”). Zaletą funkcji ewaluacyjnej jest to, że nie interesuje jej **jak** działa dana wersja rozwiązania – interesuje ją wyłącznie efekt.
1. Pierwszy model rozwiązania przedstawiony za pomocą ciągu danych, np. liczb, liter, bądź aminokwasów. Jedną taką liczbę, literę, aminokwas, czy co tam jeszcze, nazywamy **znakiem**. Ciąg znaków nazywamy **chromosomem**.
1. Musi działać zasada **doboru naturalnego**, czyli te chromosomy, które zostaną wyżej ocenione przez funkcję ewaluacyjną, powinny mieć szansę utworzyć więcej kopii, niż te, które ostały ocenione niżej. W szczególności może się zdarzyć, że chromosom, który wypadnie bardzo źle, umrze nie pozostawiając potomstwa. Co nas prowadzi bezpośrednio do następnego punktu:
1. Chromosom musi być w stanie stworzyć swoją kopię. To akurat samo w sobie nie jest trudne. Komplikuje się trochę, gdy do **kopiowania** dodamy **krzyżowanie**. Krzyżowanie oznacza, że wybieramy dwa chromosomy (A i B) z grupy tych, których pozwalamy się kopiować, i tworzymy na ich podstawie trzeci chromosom (C), którego połowa pochodzi z chromosomu A, a druga połowa – z chromosomu B. Możemy też użyć innej metody, np. losować skąd pochodzi każdy znak, i do tego np. ustalić, że partycypacja nie musi wynosić sztywno 50/50, ale może zawierać się w przedziale od 40 do 60%. Krzyżowanie nie jest koniecznym warunkiem ewolucji,ale dzięki niemu pozytywne mutacje uzyskane w różnych chromosomach mają szansę znaleźć się w przyszłych pokoleniach w tych samych chromosomach, co być może jeszcze bardziej poprawi rozwiązanie.
1. Podczas kopiowania dochodzi do **mutacji**, czyli losowych zmian znaków w chromosomie na inne. Zamiana jednego znaku w chromosomie na drugi nie musi być sensowna z naszego punktu widzenia, ale chromosom ze zmienionym znakiem powinien wciąż reprezentować jakieś rozwiązanie – nieważne, czy lepsze, czy gorsze, ważne żeby było. **Współczynnik mutacji** określa, jaka część całego chromosomu ulegnie zmutowaniu. Duży współczynnik mutacji oznacza, że w kolejnych pokoleniach następuje dużo zmian, co w teorii pozwala na szybkie przejście od pierwszego modelu rozwiązania do wersji już częściowo zoptymalizowanej, ale w sytuacji, gdy do osiągnięcia idealnego rozwiązania niewiele już brakuje, warto go przykręcić, bo duża wartość tego współczynnika faworyzuje gwałtowne, stosunkowo duże zmiany, a utrudnia te delikatne i precyzyjne.

I to wszystko. Jeżeli gdziekolwiek natkniecie się na sytuację, w której występuje wszystkie te pięć czynników, to znaczy, że występuje tam ewolucja. Nie że może wystąpić, tylko że występuje. Te czynniki działające w czasie to właśnie ewolucja, ni mniej ni więcej.

A teraz, jak to się ma do małp piszących wiersze.

Jak łatwo się domyślić, aby ewolucja mogła zadziałać, małpy z mojego projektu musiały różnić trochę od małp z klasycznego argumentu kreacjonistów. Przede wszystkim, każda moja małpa była chromosomem, więc za każdym razem wypisywała na klawiaturze dokładnie to samo. Następnie dzieło jej życia było porównywane przydzieloną małpie linijką tekstu i na tej podstawie było określane, ile małpie przysługuje małpiątek. Do tego, aby nie zarżnąć swojego komputera, zamieniłem milion małp piszących Hamleta, na siedemset pięćdziesiąt małp na linijkę, piszących pierwszą zwrotkę poematu „Mythopeia” Tolkiena. Pierwsza zwrotka Mythopei składa się z ośmiu linijek, w efekcie więc daje to sześć tysięcy człekokształtnych. Uznałem, że skala zostaje zachowana – działanie mojego programu na tekście wielkości Hamleta trwałoby dużo dłużej, ale poza tym nie różniłoby się w żaden sposób – a na jednej zwrotce Tolkiena łatwiej mi będzie dojrzeć i opisać każdy szczegół procesu.

Po kolei więc:

1. Problemem do rozwiązania było napisanie linijki tekstu możliwie podobne do przydzielonej danej małpie (czyli chromosomowi) linijki Mythopoei, a w idealnym przypadku dokładnie takiej samej jak ona. Znakiem w chromosomie była po prostu litera tekstu (nazwałem to **trybem tekstowym**), a wynikiem funkcji ewaluacyjnej był stosunek ilości prawidłowych liter na prawidłowych miejscach w linijce do łącznej długości całej linijki. (Aby utrudnić sobie życie napisałem też drugą wersję funkcji ewaluacyjnej, która traktowała linijki jak ciągi bitów, a znakiem w chromosomie był pojedynczy bit – ale daruję sobie opisywanie tutaj tej wersji, nazwanej **trybem binarnym,** bo wydaje mi się, że ta notka i tak jest już dość długa i skomplikowana).
1. Pierwszym modelem, od którego zaczął się algorytm ewolucji, był ciąg losowo dobranych liter o długości takiej, jak długość odpowiedniej linijki Mythopoei. Innymi słowy, w pierwszym pokoleniu małpa po prostu nacisnęła dowolne klawisze. Po przydzieleniu ocen następowało przyznawanie liczby potomków. Każda małpa miała prawo do (*ocena_małpy* / *suma_ocen*) \* *wielkosc_populacji*. Wiem, że sumowanie, mnożenie i dzielenie to trudne operacje, postaram się więc wyjaśnić to na przykładzie: Załóżmy, że małpa poprawnie wystukała co piątą literę w swojej linijce. Jedna na pięć liter oznacza, że funkcja ewaluacyjna przydzieliła jej ocenę 0.2 . Niewiele, z naszej małpy żaden geniusz, ale okazuje się, że pozostałe 749 małp wypadło jeszcze gorzej, prawidłowo wystukując tylko co dziesiątą literę, a więc ocena każdej z nich to 0.1, a łączna suma ocen to 75.1 . Na tym tle nasza bohaterka to prawdziwa Szymborska, a nasz powyższy wzór przedstawia się następująco: (0.2 / 75.1) \* 750 = 1.9973… Ten drobny ułamek możemy spokojnie zaokrąglić i w ten oto sposób dowiadujemy się, że Szymborska ma prawo do dwóch małpiątek, które – jeśli tylko mutacje nie będą zbyt negatywne – będą równie inteligentne co ona. Każda z pozostałych małp ma prawo jedynie do (0.1 / 75.1) \* 750 = 0.9986… , czyli do jednego małpiątka, poza jedną, losowo wybraną sierotką, która pozostaje bezdzietna, ponieważ chcemy utrzymać stałą populację małp, a skoro Szymborska będzie miała o jedno dziecko więcej, to kogoś trzeba jednego dziecka pozbawić. W ten sposób przy okazji poznawania programowania ewolucyjnego dowiadujemy się, że życie nie jest fair.
1. Do kopiowania dokładamy krzyżowanie w ten sposób, że najlepszy chromosom krzyżuje się z drugim najlepszym, trzeci z czwartym, i tak dalej. W naszym przykładzie oznacza to, że dwa małpiątka przyznane Szymborskiej będą miały połowę genów małpy na drugim miejscu (czyli losowo wybranej jednej z tych, które uzyskały wyniki 0.1). Być może ucierpi na tym ich inteligencja, ale z drugiej strony małpiątko przyznane małpie z pozycji drugiej będzie miało połowę genów Szymborskiej. (Aby trochę uprościć, pominąłem w moim projekcie kwestię płci – po prostu zakładam, że dwie dowolne małpy można skrzyżować. Z praktycznego punktu widzenia nie jest to duża różnica w porównaniu do sytuacji, gdy role samiec/samica są przydzielone na stałe).
1. Podczas tworzenia kopii chromosomów dochodzi do mutacji, czyli losowo wybrane znaki w wystukiwanej linijce zostają zastąpione innymi znakami. Współczynnik mutacji ustawiłem na 0.4, czyli w każdym danym pokoleniu 40% znaków w linijce zostało losowo zmienionych.

Efekty? Oto przykładowe działanie programu:

```
Original poem:
you look at trees and label them just so,
(for trees are "trees," and growing is "to grow")
you walk the earth and tread with solemn pace
one of the many minor globes of space:
a star's a star, some matter in a ball
compelled to courses mathematical
amid the regimented, cold, inane,
where destined atoms are each moment slain.
number of genomes = 6000

----- generation = 0 -----
nq@s!h?xzvt2hle2j(*hx-!:u2p,&c2!1!.r1.lcg,,s:wq)1@ : 0.071428575
p|s lskn0"tgzndm$| h|5nlreon@('ku)c;6)w1!1vnj-6c'% : 0.08
rc@j"oc1"a&(fr ffp5@uk4v-*@$)'i1@,6pdy "m36,hn g(z : 0.04347826
1p;al i@gg2x,6h z0|%0fsduvnpb?cxhw0!:*o,$|hsh.y$"l : 0.051282052
vjz&)|d"-(dsp5.d;$20aor6x,jqym56v&|zvh|k?,rx("c;py : 0.07692308
3yj"0%gf()%0awtr&6|&h%g,yi!)e%fd*ub3%.fz"z6wri,&so : 0.05882353
?-uc"'oov4"?'4&hl3:1!n',dq.y$,oe"0(xz21rs-xcgain6z : 0.0882353
xg-21k?:'lb-w.q "!cv5x6%0j!dafh@y)";;4y%-cu(be,3%1 : 0.06818182
chromosomes = 6000
.........................
----- generation = 25 -----
yqu lo?kzat ele2s *nd-lauepatcem1jbs1 sc,|,s:wq)1w : 0.61904764
(|rr srees aznd"$rdhn5"laednh(oki;g isw0!ov%jow")| : 0.52
yo@ "al1 ah( r ftp5aak4tr*@e)witm 6odemnmpach| g(z : 0.5217391
oze lf @he2xany z0norfgdob)pb?cxspaceb|,$|hsn.y$"l : 0.5897436
a ztard"&a sp5r,;$o0e mlx*er in v&bavl|k?,rx("c;py : 0.61538464
cymxelled %0awourse3 %ath(iat%cdl|b3%.fz"26iri,&st : 0.64705884
amidwtho rjgi4&nte:1 c',d, ynane"|cxzt1rstxcg4in6z : 0.6764706
wger1 w:sti&ed  "!ms yr% jachfm@me";;sl%inu|be,3%d : 0.59090906
chromosomes = 6000
.........................
----- generation = 50 -----
you look at trees andrlabel,them jmst so,|,s: q)&w : 0.9285714
(for trees azo "$reesv"landn@rowing is 1to arow")| : 0.82
yo@ walk the & rth5anh tread witm solemn pace| kpz : 0.8695652
one of the many rinor gdobev"of space:|,$|hsn?y$"% : 0.8974359
a star'sea star, some m xter in a ball|k?ed0)"c;py : 0.9230769
compelled to course! mathematicwl|b;%.f!"z64riy&sv : 0.9411765
amid the regi4ented, c'ld, inane,|rxzt1rs-xcgai16p : 0.9411765
where westined atoms ar% each moment slainu|be,33d : 0.9318182
chromosomes = 6000
.........................
----- generation = 75 -----
you look at trees and label them just so, : 1.0
(for trees are "trees," andngrowing is "to grow")| : 0.98
you walk the earth and tread with solemn pace : 1.0
one of the many minor globes of space: : 1.0
a star's a star, some m%tter in a ball|$?,r(("c2py : 0.974359
compelled to courses mathematical : 1.0
amid the regimented, cold, inane, : 1.0
where destined atoms are each moment slain. : 1.0
chromosomes = 6000
.............
--- Result:
you look at trees and label them just so, : 1.0
(for trees are "trees," and growing is "to grow") : 1.0
you walk the earth and tread with solemn pace : 1.0
one of the many minor globes of space: : 1.0
a star's a star, some matter in a ball : 1.0
compelled to courses mathematical : 1.0
amid the regimented, cold, inane, : 1.0
where destined atoms are each moment slain. : 1.0
--- finished after 113 turns.
```

![Ewolucja chromosomów reprezentujących pierwszych osiem linijek poematu "Mythopoeia" J. R. R. Tolkiena.](/assets/posts/planeta-malp/ag_mythopoeia.png)

Oś pionowa wykresu przedstawia wartość funkcji ewaluacyjnej, a oś pozioma ilość pokoleń po których najlepszy z chromosomów w populacji osiąga daną ocenę. Różnokolorowe linie przedstawiają wyniki dla każdej z ośmiu linijek Mythopoei z osobna. Jak widać, rozwój w początkowej fazie działania algorytmu jest niezwykle szybki – chromosomy już w 50 pokoleniu osiągają oceny 0.85-0.90, mimo iż najlepsze wartości dla chromosomów z pierwszego pokolenia wynoszą 0.05-0.15. Po tej fazie szybkiego wzrostu następuje jednak hamowanie – potrzeba kolejnych pięćdziesięciu pokoleń by przebyć drogę od oceny 0.90 do 1.0.

Podobny test wykonałem dla poematu Edgara Allana Poe „Raven”. Prędkość dochodzenia do pełnej zgodności była praktycznie ta sama: użyłem tej samej liczby chromosomów na linię tekstu i tego samego współczynika mutacji, a linijki „Raven” są podobnej długości, co te w „Mythopoei”. Ilość tekstu jest większa, ale w moim programie, w którym każda linijka ewoluuje osobno, nie ma to znaczenia.

Istnieją jednak pewne ograniczenia. W trybie tekstowym większość mutacji jest neutralna. Jeśli chcemy uzyskać „Ala ma kota”, a dwa nasze chromosomy dają wyniki „Alb ma kota” i „Alf ma kota” (co gorsza dla kota), w obu przypadkach funkcja ewaluacyjna da ten sam wynik: jeden znak na jedenaście jest błędny, więc zgodność wynosi 0,9090… Im linijka dłuższa, tym większa szansa, że mutacja spowoduje po prostu zmianę jednego błędu na drugi, co nie wpłynie w żaden sposób na jej ocenę. W praktyce oznacza to, że poniżej pewnej ilości chromosomów przypadających na linijkę, i/lub poniżej pewnego współczynnika mutacji gwałtownie zwalnia: W moim eksperymencie przy 125 chromosomach na linijkę i współczynniku mutacji 0.2 (zamiast odpowiednio 750 i 0.4) już w co drugim przypadku jedna z linijek prawie w ogóle nie poprawiała swojej oceny, ponieważ wszystkie jej mutacje były neutralne.

Sposobem na to jest dostosowanie ilości chromosomów i współczynnika mutacji, albo zmiana trybu z tekstowego na inny – np. binarny. Tryb binarny ma tę zaletę, że każda mutacja jest albo pozytywna, albo negatywna. Neutralne nie występują.

A więc mój temat na następny wpis o algorytmach ewolucyjnych: tryb binarny i inne, bardziej skomplikowane sposoby reprezentacji danych. Do przeczytania 😉
