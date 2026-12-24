// Words everyone knows, things that can be seen and drawn, our own lists: for
// Hangman's bot, the word search and Draw and guess. Small letters, none
// under three or over ten, no spaces; Turkish i and ı as they're written.
const split = (s) => s.trim().split(/\s+/);

export const COMMON = {
  en: split(`
    apple banana cherry orange lemon grape melon peach carrot onion potato
    tomato pepper garlic cucumber mushroom bread cheese butter honey sugar
    coffee cookie pizza burger noodle sandwich pancake popcorn chocolate
    icecream egg fish soup salad cake
    cat dog horse cow sheep goat rabbit mouse tiger lion elephant giraffe
    monkey zebra camel bear wolf fox deer frog snake turtle crocodile lizard
    spider butterfly bee ant snail octopus shark whale dolphin crab penguin
    owl eagle parrot duck chicken peacock flamingo hedgehog squirrel kangaroo
    tree flower rose tulip cactus leaf forest mountain volcano island desert
    beach river waterfall ocean cloud rainbow lightning snowflake sun moon
    star planet comet
    house castle tower bridge lighthouse windmill tent igloo pyramid church
    hospital school library museum farm garden fountain
    door window chair table sofa bed lamp mirror carpet clock stairs chimney
    fridge oven kettle spoon fork knife plate bottle glass basket bucket broom
    candle umbrella pillow blanket ladder hammer saw nail screwdriver
    scissors needle button rope lock key battery
    car bus truck train tram bicycle motorcycle tractor ambulance airplane
    helicopter rocket balloon parachute boat ship submarine anchor wheel
    hat shirt trousers dress skirt sock shoe boot glove scarf jacket belt
    crown necklace earring glasses watch wallet backpack suitcase
    guitar piano violin drum trumpet flute microphone headphones radio
    television camera telephone computer keyboard printer book newspaper
    letter envelope stamp pencil eraser ruler brush map globe
    ball kite puzzle robot doll dice chess racket skateboard surfboard
    trophy medal whistle present
    hand foot nose ear eye mouth tooth beard heart brain skeleton
    pirate wizard clown king queen knight astronaut firefighter doctor cook
    painter fisherman dentist mermaid dragon ghost monster unicorn dinosaur
    snowman scarecrow treasure magnet telescope microscope compass
    hourglass
  `),
  tr: split(`
    elma armut kiraz portakal limon üzüm karpuz kavun çilek muz şeftali
    kayısı incir nar havuç soğan patates domates biber sarımsak salatalık
    patlıcan mantar mısır ekmek peynir zeytin yumurta bal şeker kahve çay
    simit börek baklava lokum pilav makarna çorba salata köfte pasta
    dondurma çikolata
    kedi köpek at inek koyun keçi tavşan fare kaplan aslan fil zürafa maymun
    zebra deve ayı kurt tilki geyik kurbağa yılan kaplumbağa timsah
    kertenkele örümcek kelebek arı karınca salyangoz ahtapot köpekbalığı
    balina yunus yengeç penguen baykuş kartal papağan ördek tavuk horoz
    leylek güvercin serçe kirpi sincap kanguru eşek balık
    ağaç çiçek gül lale papatya ayçiçeği kaktüs yaprak orman dağ yanardağ ada
    çöl kumsal nehir şelale deniz bulut gökkuşağı şimşek yağmur güneş ay
    yıldız gezegen dünya
    ev kale kule köprü fener değirmen çadır piramit cami hastane okul
    kütüphane müze çiftlik bahçe çeşme
    kapı pencere sandalye masa koltuk yatak lamba ayna halı saat merdiven
    baca buzdolabı fırın çaydanlık kaşık çatal bıçak tabak şişe bardak sepet
    kova süpürge mum şemsiye yastık battaniye çekiç testere çivi tornavida
    makas iğne düğme halat kilit anahtar pil
    araba otobüs kamyon tren tramvay bisiklet motosiklet traktör ambulans
    uçak helikopter roket balon paraşüt kayık gemi denizaltı çapa tekerlek
    vapur dolmuş
    şapka gömlek pantolon elbise etek çorap ayakkabı çizme eldiven atkı ceket
    kemer taç kolye küpe gözlük cüzdan çanta bavul terlik
    gitar piyano keman davul trompet flüt bağlama mikrofon kulaklık radyo
    televizyon kamera telefon bilgisayar klavye yazıcı kitap gazete mektup
    zarf pul kalem silgi cetvel fırça harita
    top uçurtma robot bebek zar satranç raket kaykay kupa madalya düdük
    hediye tavla nazar
    el ayak burun kulak göz ağız diş sakal kalp beyin iskelet
    korsan büyücü palyaço kral kraliçe şövalye astronot itfaiyeci doktor aşçı
    ressam balıkçı berber ejderha hayalet canavar dinozor kardanadam korkuluk
    hazine mıknatıs teleskop mikroskop pusula
  `).filter((w) => w.length > 2),
};
