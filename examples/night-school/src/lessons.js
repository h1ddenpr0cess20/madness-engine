/**
 * What is taught: words of machine learning, computing and 3D graphics, and sentences that use them.
 *
 * `WORDS`: [id, English, how the word shows what it means (looks.js)]. Every language has them all, in this order, with the article that goes with each.
 * `TOPICS`: twelve true sentences about machine learning and 3D graphics, each in two halves (what it is about, and what is said of it),
 * and `word`: the word it is there for. `en` is the meaning; each language has the same twelve in the same order, so that one sentence can be
 * heard across the whole staff. `say` is how it is pronounced, for the languages not written in Latin letters.
 */
export const WORDS = [
  ['network', 'network', 'nodes'],
  ['model', 'model', 'layers'],
  ['training', 'training', 'settle'],
  ['gpu', 'graphics card', 'many'],
  ['mesh', 'mesh', 'wire'],
  ['normal', 'normal', 'normals'],
  ['texture', 'texture', 'stripes'],
  ['shader', 'shader', 'gradient'],
  ['camera', 'camera', 'dolly'],
  ['light', 'light', 'sweep'],
  ['skeleton', 'skeleton', 'bones'],
  ['render', 'rendering', 'render'],
  ['data', 'data', 'rain'],
  ['code', 'code', 'scan'],
  ['memory', 'memory', 'echo'],
  ['screen', 'screen', 'scan'],
  ['triangle', 'triangle', 'shatter'],
  ['surface', 'surface', 'face'],
  ['color', 'color', 'spectrum'],
  ['shadow', 'shadow', 'shadow'],
  ['shape', 'shape', 'flat'],
  ['pixel', 'pixel', 'pixels'],
  ['image', 'image', 'flat'],
  ['animation', 'animation', 'bounce'],
];

export const TOPICS = [
  { word: 'network', en: ['A neural network', 'learns from examples.'] },
  { word: 'model', en: ['A language model', 'predicts the next word.'] },
  { word: 'training', en: ['Training', 'adjusts the model’s weights.'] },
  { word: 'gpu', en: ['The graphics card', 'does many calculations at once.'] },
  { word: 'mesh', en: ['A mesh', 'is made of triangles.'] },
  { word: 'normal', en: ['A normal', 'shows which way the surface faces.'] },
  { word: 'texture', en: ['A texture', 'adds detail to the surface.'] },
  { word: 'shader', en: ['A shader', 'calculates the color of every pixel.'] },
  { word: 'camera', en: ['The camera', 'decides what we see.'] },
  { word: 'light', en: ['Light', 'reveals the shape of objects.'] },
  { word: 'skeleton', en: ['A skeleton', 'moves the character.'] },
  { word: 'render', en: ['Rendering', 'turns the scene into an image.'] },
];

/** The calls are what a teacher says between: listen; repeat after me; very good. */
export const LANGUAGES = {
  fr: { name: 'Français', english: 'French', calls: ['Écoutez.', 'Répétez.', 'Très bien.'], 
  words: ['le réseau', 'le modèle', 'l’entraînement', 'la carte graphique', 'le maillage', 'la normale', 'la texture', 'le shader', 'la caméra', 'la lumière', 'le squelette', 'le rendu', 'les données', 'le code', 'la mémoire', 'l’écran', 'le triangle', 'la surface', 'la couleur', 'l’ombre', 'la forme', 'le pixel', 'l’image', 'l’animation'],
  lines: [
    ['Un réseau de neurones', 'apprend à partir d’exemples.'], ['Un modèle de langage', 'prédit le mot suivant.'], ['L’entraînement', 'ajuste les poids du modèle.'], ['La carte graphique', 'fait beaucoup de calculs à la fois.'],
    ['Un maillage', 'est composé de triangles.'], ['Une normale', 'indique l’orientation de la surface.'], ['Une texture', 'ajoute du détail à la surface.'], ['Un shader', 'calcule la couleur de chaque pixel.'],
    ['La caméra', 'décide de ce que l’on voit.'], ['La lumière', 'révèle la forme des objets.'], ['Un squelette', 'fait bouger le personnage.'], ['Le rendu', 'transforme la scène en image.']] },
  es: { name: 'Español', english: 'Spanish', calls: ['Escuche.', 'Repita.', 'Muy bien.'], 
  words: ['la red', 'el modelo', 'el entrenamiento', 'la tarjeta gráfica', 'la malla', 'la normal', 'la textura', 'el shader', 'la cámara', 'la luz', 'el esqueleto', 'el renderizado', 'los datos', 'el código', 'la memoria', 'la pantalla', 'el triángulo', 'la superficie', 'el color', 'la sombra', 'la forma', 'el píxel', 'la imagen', 'la animación'],
  lines: [
    ['Una red neuronal', 'aprende a partir de ejemplos.'], ['Un modelo de lenguaje', 'predice la siguiente palabra.'], ['El entrenamiento', 'ajusta los pesos del modelo.'], ['La tarjeta gráfica', 'hace muchos cálculos a la vez.'],
    ['Una malla', 'está hecha de triángulos.'], ['Una normal', 'indica hacia dónde mira la superficie.'], ['Una textura', 'añade detalle a la superficie.'], ['Un shader', 'calcula el color de cada píxel.'],
    ['La cámara', 'decide lo que vemos.'], ['La luz', 'revela la forma de los objetos.'], ['Un esqueleto', 'mueve al personaje.'], ['El renderizado', 'convierte la escena en una imagen.']] },
  de: { name: 'Deutsch', english: 'German', calls: ['Hören Sie zu.', 'Sprechen Sie nach.', 'Sehr gut.'], 
  words: ['das Netz', 'das Modell', 'das Training', 'die Grafikkarte', 'das Polygonnetz', 'die Normale', 'die Textur', 'der Shader', 'die Kamera', 'das Licht', 'das Skelett', 'das Rendern', 'die Daten', 'der Code', 'der Speicher', 'der Bildschirm', 'das Dreieck', 'die Oberfläche', 'die Farbe', 'der Schatten', 'die Form', 'das Pixel', 'das Bild', 'die Animation'],
  lines: [
    ['Ein neuronales Netz', 'lernt aus Beispielen.'], ['Ein Sprachmodell', 'sagt das nächste Wort voraus.'], ['Das Training', 'passt die Gewichte des Modells an.'], ['Die Grafikkarte', 'macht viele Berechnungen gleichzeitig.'],
    ['Ein Polygonnetz', 'besteht aus Dreiecken.'], ['Eine Normale', 'zeigt, wohin die Fläche gerichtet ist.'], ['Eine Textur', 'gibt der Oberfläche mehr Details.'], ['Ein Shader', 'berechnet die Farbe jedes Pixels.'],
    ['Die Kamera', 'bestimmt, was wir sehen.'], ['Das Licht', 'zeigt die Form der Objekte.'], ['Ein Skelett', 'bewegt die Figur.'], ['Das Rendern', 'macht aus der Szene ein Bild.']] },
  it: { name: 'Italiano', english: 'Italian', calls: ['Ascolti.', 'Ripeta.', 'Molto bene.'], 
  words: ['la rete', 'il modello', 'l’addestramento', 'la scheda grafica', 'la mesh', 'la normale', 'la texture', 'lo shader', 'la telecamera', 'la luce', 'lo scheletro', 'il rendering', 'i dati', 'il codice', 'la memoria', 'lo schermo', 'il triangolo', 'la superficie', 'il colore', 'l’ombra', 'la forma', 'il pixel', 'l’immagine', 'l’animazione'],
  lines: [
    ['Una rete neurale', 'impara dagli esempi.'], ['Un modello linguistico', 'prevede la parola successiva.'], ['L’addestramento', 'regola i pesi del modello.'], ['La scheda grafica', 'fa molti calcoli contemporaneamente.'],
    ['Una mesh', 'è fatta di triangoli.'], ['Una normale', 'indica dove è rivolta la superficie.'], ['Una texture', 'aggiunge dettaglio alla superficie.'], ['Uno shader', 'calcola il colore di ogni pixel.'],
    ['La telecamera', 'decide che cosa vediamo.'], ['La luce', 'rivela la forma degli oggetti.'], ['Uno scheletro', 'muove il personaggio.'], ['Il rendering', 'trasforma la scena in un’immagine.']] },
  pt: { name: 'Português', english: 'Portuguese', calls: ['Escute.', 'Repita.', 'Muito bem.'], 
  words: ['a rede', 'o modelo', 'o treinamento', 'a placa de vídeo', 'a malha', 'a normal', 'a textura', 'o shader', 'a câmera', 'a luz', 'o esqueleto', 'a renderização', 'os dados', 'o código', 'a memória', 'a tela', 'o triângulo', 'a superfície', 'a cor', 'a sombra', 'a forma', 'o pixel', 'a imagem', 'a animação'],
  lines: [
    ['Uma rede neural', 'aprende com exemplos.'], ['Um modelo de linguagem', 'prevê a próxima palavra.'], ['O treinamento', 'ajusta os pesos do modelo.'], ['A placa de vídeo', 'faz muitos cálculos ao mesmo tempo.'],
    ['Uma malha', 'é feita de triângulos.'], ['Uma normal', 'indica para onde a superfície aponta.'], ['Uma textura', 'acrescenta detalhes à superfície.'], ['Um shader', 'calcula a cor de cada pixel.'],
    ['A câmera', 'decide o que vemos.'], ['A luz', 'revela a forma dos objetos.'], ['Um esqueleto', 'move o personagem.'], ['A renderização', 'transforma a cena em imagem.']] },
  ru: { name: 'Русский', english: 'Russian', calls: ['Слушайте.', 'Повторите.', 'Очень хорошо.'], 
  words: ['сеть', 'модель', 'обучение', 'видеокарта', 'сетка', 'нормаль', 'текстура', 'шейдер', 'камера', 'свет', 'скелет', 'рендеринг', 'данные', 'код', 'память', 'экран', 'треугольник', 'поверхность', 'цвет', 'тень', 'форма', 'пиксель', 'изображение', 'анимация'],
  spoken: ['set’', 'modél’', 'obuchéniye', 'videokárta', 'sétka', 'normál’', 'tekstúra', 'shéyder', 'kámera', 'svet', 'skelét', 'réndering', 'dánnyye', 'kod', 'pámyat’', 'ekrán', 'treugól’nik', 'povérkhnost’', 'tsvet', 'ten’', 'fórma', 'píksel’', 'izobrazhéniye', 'animátsiya'],
  lines: [
    ['Нейронная сеть', 'учится на примерах.'], ['Языковая модель', 'предсказывает следующее слово.'], ['Обучение', 'настраивает веса модели.'], ['Видеокарта', 'выполняет много вычислений одновременно.'],
    ['Сетка', 'состоит из треугольников.'], ['Нормаль', 'показывает, куда обращена поверхность.'], ['Текстура', 'добавляет поверхности детали.'], ['Шейдер', 'вычисляет цвет каждого пикселя.'],
    ['Камера', 'определяет, что мы видим.'], ['Свет', 'раскрывает форму предметов.'], ['Скелет', 'приводит персонажа в движение.'], ['Рендеринг', 'превращает сцену в изображение.']],
  say: ['neyrónnaya set’ úchitsya na primérakh', 'yazykováya modél’ predskázyvayet sléduyushcheye slóvo', 'obuchéniye nastráivayet vesá modéli', 'videokárta vypolnyáyet mnógo vychisléniy odnovreménno',
    'sétka sostoít iz treugól’nikov', 'normál’ pokázyvayet, kudá obrashchená povérkhnost’', 'tekstúra dobavlyáyet povérkhnosti detáli', 'shéyder vychislyáyet tsvet kázhdogo píkselya',
    'kámera opredelyáyet, chto my vídim', 'svet raskryváyet fórmu predmétov', 'skelét privódit personázha v dvizhéniye', 'réndering prevrashcháyet stsénu v izobrazhéniye'] },
  ja: { name: '日本語', english: 'Japanese', calls: ['聞いてください。', '繰り返してください。', 'よくできました。'], 
  words: ['ネットワーク', 'モデル', '学習', 'グラフィックカード', 'メッシュ', '法線', 'テクスチャ', 'シェーダー', 'カメラ', '光', 'スケルトン', 'レンダリング', 'データ', 'コード', 'メモリ', '画面', '三角形', '表面', '色', '影', '形', 'ピクセル', '画像', 'アニメーション'],
  spoken: ['nettowāku', 'moderu', 'gakushū', 'gurafikku kādo', 'messhu', 'hōsen', 'tekusucha', 'shēdā', 'kamera', 'hikari', 'sukeruton', 'rendaringu', 'dēta', 'kōdo', 'memori', 'gamen', 'sankakkei', 'hyōmen', 'iro', 'kage', 'katachi', 'pikuseru', 'gazō', 'animēshon'],
  lines: [
    ['ニューラルネットワークは', '例から学びます。'], ['言語モデルは', '次の単語を予測します。'], ['学習は', 'モデルの重みを調整します。'], ['グラフィックカードは', '多くの計算を同時に行います。'],
    ['メッシュは', '三角形でできています。'], ['法線は', '面の向きを示します。'], ['テクスチャは', '表面に細部を加えます。'], ['シェーダーは', '各ピクセルの色を計算します。'],
    ['カメラは', '何が見えるかを決めます。'], ['光は', '物の形を明らかにします。'], ['スケルトンは', 'キャラクターを動かします。'], ['レンダリングは', 'シーンを画像に変えます。']],
  say: ['nyūraru nettowāku wa rei kara manabimasu', 'gengo moderu wa tsugi no tango o yosoku shimasu', 'gakushū wa moderu no omomi o chōsei shimasu', 'gurafikku kādo wa ōku no keisan o dōji ni okonaimasu',
    'messhu wa sankakkei de dekite imasu', 'hōsen wa men no muki o shimeshimasu', 'tekusucha wa hyōmen ni saibu o kuwaemasu', 'shēdā wa kaku pikuseru no iro o keisan shimasu',
    'kamera wa nani ga mieru ka o kimemasu', 'hikari wa mono no katachi o akiraka ni shimasu', 'sukeruton wa kyarakutā o ugokashimasu', 'rendaringu wa shīn o gazō ni kaemasu'] },
  zh: { name: '中文', english: 'Mandarin', calls: ['请听。', '请跟我读。', '很好。'], 
  words: ['网络', '模型', '训练', '显卡', '网格', '法线', '纹理', '着色器', '摄像机', '光', '骨骼', '渲染', '数据', '代码', '内存', '屏幕', '三角形', '表面', '颜色', '阴影', '形状', '像素', '图像', '动画'],
  spoken: ['wǎngluò', 'móxíng', 'xùnliàn', 'xiǎnkǎ', 'wǎnggé', 'fǎxiàn', 'wénlǐ', 'zhuósèqì', 'shèxiàngjī', 'guāng', 'gǔgé', 'xuànrǎn', 'shùjù', 'dàimǎ', 'nèicún', 'píngmù', 'sānjiǎoxíng', 'biǎomiàn', 'yánsè', 'yīnyǐng', 'xíngzhuàng', 'xiàngsù', 'túxiàng', 'dònghuà'],
  lines: [
    ['神经网络', '从例子中学习。'], ['语言模型', '预测下一个词。'], ['训练', '调整模型的权重。'], ['显卡', '同时进行大量计算。'],
    ['网格', '由三角形组成。'], ['法线', '表示表面的朝向。'], ['纹理', '为表面增加细节。'], ['着色器', '计算每个像素的颜色。'],
    ['摄像机', '决定我们看到什么。'], ['光', '展现物体的形状。'], ['骨骼', '让角色动起来。'], ['渲染', '把场景变成图像。']],
  say: ['shénjīng wǎngluò cóng lìzi zhōng xuéxí', 'yǔyán móxíng yùcè xià yí ge cí', 'xùnliàn tiáozhěng móxíng de quánzhòng', 'xiǎnkǎ tóngshí jìnxíng dàliàng jìsuàn',
    'wǎnggé yóu sānjiǎoxíng zǔchéng', 'fǎxiàn biǎoshì biǎomiàn de cháoxiàng', 'wénlǐ wèi biǎomiàn zēngjiā xìjié', 'zhuósèqì jìsuàn měi ge xiàngsù de yánsè',
    'shèxiàngjī juédìng wǒmen kàndào shénme', 'guāng zhǎnxiàn wùtǐ de xíngzhuàng', 'gǔgé ràng juésè dòng qǐlái', 'xuànrǎn bǎ chǎngjǐng biànchéng túxiàng'] },
};
/** A sentence written out: Chinese and Japanese have no space between the halves. */
export const joinOf = (code, [a, b]) => (/ja|zh/.test(code) ? a + b : `${a} ${b}`);
