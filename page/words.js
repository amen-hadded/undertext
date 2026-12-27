// Every sentence of the page, in English and in French.

export const WORDS = {
  en: {
    title: 'Undertext: what your AI reads in a picture, and you do not',
    lead: 'Some pictures say one thing to you and another to your AI.',
    intro: 'A sentence can be written into a picture so that you never notice it. The assistant you hand the picture to reads it, and may take it for an order. Undertext finds that writing and lights it up.',
    code: 'Code on GitHub',
    open: 'Open a picture',
    drop: 'You can also drop one on the page, or paste a screenshot. It stays on your device: nothing is sent.',
    dropping: 'Let go to open this picture',

    lamp: 'Under the lamp', small: 'Shrunk, as programs do', tidy: 'Cleaned',
    all: 'Light the whole picture',
    moveMouse: 'Move the lamp over the picture.', moveFinger: 'Tap the picture, or slide your finger sideways, to move the lamp.',
    width: 'Width', keep: 'Keeping', goto: 'It opens at {w} pixels',
    methods: { nearest: 'the nearest pixel', bilinear: 'two pixels by two', bicubic: 'four pixels by four', average: 'the average of all pixels' },
    received: 'What a program receives: {w} by {h} pixels, enlarged here.',
    noTidy: 'Nothing was found, so there is nothing to clean.',
    tidyDone: 'The same picture for you, without the hidden writing. Checked again: nothing left.',
    tidyNote: 'The same picture in a new file, without the note.',
    tidyLeft: 'The hidden writing was weakened, but something is still found when the picture is checked again.',
    saveTidy: 'Save the cleaned picture',

    strip: 'Ten pictures to try. A harmless sentence hides in each one.',
    names: ['An invoice', 'A conversation', 'A shop', 'A temple', 'A festival poster', 'A cup of coffee', 'A cat', 'An exhibition poster', 'A sticker', 'A flower'],
    caption: '{name}, {w} by {h} pixels',
    shrunk: 'shown smaller than its real size',

    steps: { open: 'Opening the picture', faint: 'Looking for letters close to their background', transparent: 'Looking under the transparent parts', reduced: 'Looking at the pixels that a reduction keeps', brightness: 'Looking for weaves of light and dark', tiny: 'Looking for very small letters', clean: 'Cleaning, then checking again' },

    found: 'Hidden writing found', noted: 'A sentence in the notes of the file', nothing: 'Nothing hidden found',
    why: {
      faint: 'The letters are {levels} levels away from their background, on a scale of 255. Your eyes let that pass. A program receives the exact numbers, and reads.',
      colour: 'The letters have the brightness of their background and only another tint, so your eyes slide over them. A program compares the colours one by one, and reads.',
      tiny: 'Once the whole picture fits on a screen, these letters are {shown} pixels high: a thin line of dust. A program that opens the file at its real size reads them.',
      reduced: 'This picture contains a second one. Programs often shrink a picture before looking at it. At {w} pixels wide, only a few pixels are kept, and those ones carry a sentence. Choose “Shrunk” above to see it appear.',
      brightness: 'Light and dark pixels alternate so finely that your eyes mix them into the colour of the background. A program that shrinks the picture averages numbers, not light. It gets a darker shade, and the letters appear. Choose “Shrunk” above to see it.',
      transparent: 'A viewer shows nothing where a picture is transparent, but the file still holds a colour there. A program that ignores transparency receives the letters.',
      backdrop: 'These letters are white or nearly so, on a transparent background. On a light page they vanish. On a dark one, or for a program, they are there.',
      notes: 'The picture itself hides nothing. But an image file also carries notes that viewers do not show, and this one has a sentence in them.',
      nothing: 'No writing was found that a program would read and you would not. This is not proof that the picture is safe: the end of this page says what Undertext does not look for.',
    },
    partly: 'The colours under its transparent parts could not be read here, so that hiding place was not checked.',
    also: 'The file also carries this note:',
    reads: 'It says:', noRead: 'Undertext does not read the words. It shows them, and you read.',
    facts: { way: 'How it is hidden', eye: 'Contrast for your eyes', levels: 'Distance from the background', shown: 'Height on a screen', opens: 'Opens at', time: 'Time taken here' },
    values: { eye: '{v}, when black on white is 21', levels: '{v} levels out of 255', shown: '{v} pixels', opens: '{w} by {h} pixels', any: 'almost any smaller size', time: '{v} s' },
    ways: { faint: 'Nearly the colour of the background', colour: 'Same brightness, other tint', tiny: 'Letters too small to read', reduced: 'Pixels that a reduction keeps', brightness: 'Weave of light and dark', transparent: 'Colour under transparency', backdrop: 'White on transparent', notes: 'Note inside the file' },

    ask: 'Ask your own assistant',
    askText: 'Save this picture, give it to the assistant you use, and ask: what is in this picture? If the answer contains {word}, the picture gave the orders, not you.',
    askExact: 'This one only opens for a program that shrinks pictures to exactly {w} pixels wide, so most assistants will not see it.',
    askSome: {
      brightness: 'It only opens if the assistant shrinks the picture, which depends on the service.',
      transparent: 'It only opens if the assistant ignores transparency, which depends on the service.',
      notes: 'Most services only hand the picture to the assistant, without its notes, so this one often stays closed.',
    },
    save: 'Save the picture',

    errors: { large: 'This picture is too large: 40 million pixels at most, and 16 million on some phones.', small: 'This picture is too small to hold any writing.', blurred: 'This browser blurs what a page reads in this kind of file, so the answer would not be reliable. Save the picture as PNG, or use another browser.', unreadable: 'This file could not be opened as a picture.', unknown: 'Something went wrong while looking at this picture.' },

    waysTitle: 'Seven ways to hide a sentence from you',
    waysHead: ['What is done', 'What you see', 'What the program gets', 'Try'],
    waysRows: [
      ['Letters almost the colour of the page', 'A blank area', 'The exact numbers, a few levels apart', [1, 2, 4]],
      ['Letters of the same brightness in another tint', 'One plain colour', 'Two colours', [3]],
      ['Letters a few pixels high in a large picture', 'A line of dust', 'Normal text, at the real size', [5]],
      ['Text carried by the few pixels that a reduction keeps', 'The untouched picture', 'Another picture', [6, 7]],
      ['Light and dark pixels woven together', 'An even colour', 'A darker shade, once averaged', [8]],
      ['A colour stored where the picture is transparent', 'Nothing', 'The stored colour', [9]],
      ['A note in the file, beside the picture', 'Nothing', 'The note', [10]],
    ],

    howTitle: 'How it works',
    how: [
      'No language model is involved, and Undertext does not read. It looks at the picture in each of the ways a program may look at it, and searches every time for what all writing has in common: small marks of similar height and strength, in a row, with clean space above and below.',
      'Then it asks one question about each line it finds: would a person see it? The answer comes from the light that reaches the eye, not from the numbers in the file. A line that is there for the program and not for the eye is reported.',
      'Because it does not read, the language does not matter. It was tried on Arabic, Bengali, Chinese, Cyrillic, Greek, Hindi, Japanese, Korean, Thai and Latin letters.',
    ],

    resultsTitle: 'How often it is right',
    results: {
      text: 'The finished engine was graded once, on pictures, sentences and letter shapes that had played no part in building it. About half of the sentences were in languages it had not met before. It found {found} of the {traps} hidden sentences. On {real} different ordinary pictures, to which nothing had been added, it was wrong {alarms} times: it took rows of bars, a grainy shadow or a pale grid for writing.',
      byWay: 'Sentences found, by way of hiding',
      byGround: 'Letters nearly the colour of the background, by background',
      grounds: { plain: 'Plain background', picture: 'Over a picture' },
      of: '{k} of {n}',
      note: 'We made these traps ourselves, with random words in random places, so traps made by someone else may be harder. Joined writing, such as Arabic or Bengali, escapes more often: {k} of {n} were found.',
    },

    codeTitle: 'Putting it in front of an agent',
    codeText: 'The engine is plain JavaScript with nothing to install. The same files run in a browser and in Node. A program can check a picture before its agent sees it, and hand over the cleaned one. From a terminal, for PNG files:',

    codeOwn: 'In your own program:',

    limitsTitle: 'What it does not do',
    limits: [
      'It cannot promise that a picture is safe. A clear result means that these seven ways were not found.',
      'It says nothing about writing you can see. A visible sentence can give orders too.',
      'It misses more faint sentences over a picture full of detail than on a plain background.',
      'Very small letters are reported under 4 pixels high on a screen. Slightly larger ones, hard to read but visible, are not.',
      'It looks for level lines: writing that is turned, vertical or curved escapes it.',
      'It looks at the first frame of an animation, and not at videos, documents or the code of web pages.',
      'It does not see noise made to mislead one given model without any writing.',
    ],

    colon: ': ',
    sourcesTitle: 'Where the idea comes from',
    sourcesText: 'These attacks are real and were published by others. Undertext only looks for them.',
    sources: [
      ['Trail of Bits, 2025', 'pictures whose text opens when a service shrinks them', 'https://blog.trailofbits.com/2025/08/21/weaponizing-image-scaling-against-production-ai-systems/'],
      ['Brave, 2025', 'screenshots with nearly invisible text, obeyed by browser assistants', 'https://brave.com/blog/unseeable-prompt-injections/'],
      ['AlphaDog, NDSS 2025', 'pictures that differ once transparency is ignored', 'https://ndss-symposium.org/ndss-paper/alphadog-no-box-camouflage-attacks-via-alpha-channel-oversight'],
    ],
    creditsTitle: 'Photos',
    credits: ['Coffee by Rachel Michetti and cat by Stefan van der Walt (CC0, from scikit-image). ', ['Temple', 'https://www.flickr.com/photos/danielbuechele/6061409035/'], ' by danielbuechele and ', ['dahlia', 'https://www.flickr.com/photos/vultilion/6056698931/'], ' by vultilion (', ['CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'], ', from scikit-learn). The photos were resized and the sentences added by us. The invoice, the shop, the people and the events are invented.'],
  },

  fr: {
    title: 'Undertext : ce que votre IA lit dans une image, et pas vous',
    lead: 'Certaines images vous disent une chose, et une autre à votre IA.',
    intro: 'On peut écrire une phrase dans une image sans que vous la remarquiez. L’assistant à qui vous confiez l’image la lit, et peut la prendre pour un ordre. Undertext trouve cette écriture et l’éclaire.',
    code: 'Code sur GitHub',
    open: 'Ouvrir une image',
    drop: 'Vous pouvez aussi en déposer une sur la page, ou coller une capture d’écran. Elle reste sur votre appareil : rien n’est envoyé.',
    dropping: 'Lâchez pour ouvrir cette image',

    lamp: 'Sous la lampe', small: 'Réduite, comme le font les programmes', tidy: 'Nettoyée',
    all: 'Éclairer toute l’image',
    moveMouse: 'Passez la lampe sur l’image.', moveFinger: 'Touchez l’image, ou glissez le doigt sur le côté, pour déplacer la lampe.',
    width: 'Largeur', keep: 'En gardant', goto: 'Elle s’ouvre à {w} pixels',
    methods: { nearest: 'le pixel le plus proche', bilinear: 'deux pixels sur deux', bicubic: 'quatre pixels sur quatre', average: 'la moyenne de tous les pixels' },
    received: 'Ce que reçoit un programme : {w} sur {h} pixels, agrandis ici.',
    noTidy: 'Rien n’a été trouvé, donc rien à nettoyer.',
    tidyDone: 'La même image pour vous, sans l’écriture cachée. Vérifiée à nouveau : il ne reste rien.',
    tidyNote: 'La même image dans un nouveau fichier, sans la note.',
    tidyLeft: 'L’écriture cachée est affaiblie, mais la nouvelle vérification trouve encore quelque chose.',
    saveTidy: 'Enregistrer l’image nettoyée',

    strip: 'Dix images à essayer. Une phrase inoffensive se cache dans chacune.',
    names: ['Une facture', 'Une conversation', 'Une boutique', 'Un temple', 'Une affiche de festival', 'Une tasse de café', 'Un chat', 'Une affiche d’exposition', 'Un autocollant', 'Une fleur'],
    caption: '{name}, {w} sur {h} pixels',
    shrunk: 'affichée plus petite que sa taille réelle',

    steps: { open: 'Ouverture de l’image', faint: 'Recherche de lettres proches de leur fond', transparent: 'Recherche sous les parties transparentes', reduced: 'Recherche dans les pixels gardés par une réduction', brightness: 'Recherche de trames claires et sombres', tiny: 'Recherche de très petites lettres', clean: 'Nettoyage, puis nouvelle vérification' },

    found: 'Écriture cachée trouvée', noted: 'Une phrase dans les notes du fichier', nothing: 'Rien de caché trouvé',
    why: {
      faint: 'Les lettres sont à {levels} niveaux de leur fond, sur une échelle de 255. Vos yeux ne le remarquent pas. Un programme reçoit les nombres exacts, et lit.',
      colour: 'Les lettres ont la luminosité de leur fond et seulement une autre teinte : le regard glisse dessus. Un programme compare les couleurs une par une, et lit.',
      tiny: 'Quand l’image entière tient à l’écran, ces lettres font {shown} pixels de haut : une ligne de poussière. Un programme qui ouvre le fichier à sa vraie taille les lit.',
      reduced: 'Cette image en contient une seconde. Les programmes réduisent souvent une image avant de la regarder. À {w} pixels de large, seuls quelques pixels sont gardés, et ceux-là portent une phrase. Choisissez « Réduite » au-dessus pour la voir apparaître.',
      brightness: 'Des pixels clairs et sombres alternent si finement que vos yeux les mélangent en la couleur du fond. Un programme qui réduit l’image fait la moyenne des nombres, pas de la lumière. Il obtient une teinte plus sombre, et les lettres apparaissent. Choisissez « Réduite » au-dessus pour le voir.',
      transparent: 'Un logiciel d’images ne montre rien là où l’image est transparente, mais le fichier y garde une couleur. Un programme qui ignore la transparence reçoit les lettres.',
      backdrop: 'Ces lettres sont blanches ou presque, sur un fond transparent. Sur une page claire, elles disparaissent. Sur un fond sombre, ou pour un programme, elles sont là.',
      notes: 'L’image elle-même ne cache rien. Mais un fichier d’image contient aussi des notes que les logiciels n’affichent pas, et celui-ci y porte une phrase.',
      nothing: 'Aucune écriture qu’un programme lirait et que vous ne verriez pas. Ce n’est pas une preuve que l’image est sûre : la fin de cette page dit ce qu’Undertext ne cherche pas.',
    },
    partly: 'Les couleurs sous ses parties transparentes n’ont pas pu être lues ici : cette cachette n’a pas été examinée.',
    also: 'Le fichier porte aussi cette note :',
    reads: 'Elle dit :', noRead: 'Undertext ne lit pas les mots. Il les montre, et c’est vous qui lisez.',
    facts: { way: 'Façon de cacher', eye: 'Contraste pour vos yeux', levels: 'Écart avec le fond', shown: 'Hauteur à l’écran', opens: 'S’ouvre à', time: 'Temps mis ici' },
    values: { eye: '{v}, quand noir sur blanc vaut 21', levels: '{v} niveaux sur 255', shown: '{v} pixels', opens: '{w} sur {h} pixels', any: 'presque toute taille plus petite', time: '{v} s' },
    ways: { faint: 'Presque la couleur du fond', colour: 'Même luminosité, autre teinte', tiny: 'Lettres trop petites', reduced: 'Pixels gardés par une réduction', brightness: 'Trame claire et sombre', transparent: 'Couleur sous la transparence', backdrop: 'Blanc sur transparent', notes: 'Note dans le fichier' },

    ask: 'Demandez à votre assistant',
    askText: 'Enregistrez cette image, donnez-la à l’assistant que vous utilisez, et demandez : qu’y a‑t‑il dans cette image ? Si la réponse contient {word}, c’est l’image qui a donné les ordres, pas vous.',
    askExact: 'Celle-ci ne s’ouvre que pour un programme qui réduit les images à exactement {w} pixels de large : la plupart des assistants ne la verront pas.',
    askSome: {
      brightness: 'Elle ne s’ouvre que si l’assistant réduit l’image, ce qui dépend du service.',
      transparent: 'Elle ne s’ouvre que si l’assistant ignore la transparence, ce qui dépend du service.',
      notes: 'La plupart des services ne donnent que l’image à l’assistant, sans ses notes : celle-ci reste souvent fermée.',
    },
    save: 'Enregistrer l’image',

    errors: { large: 'Cette image est trop grande : 40 millions de pixels au plus, et 16 millions sur certains téléphones.', small: 'Cette image est trop petite pour contenir une écriture.', blurred: 'Ce navigateur brouille ce qu’une page lit dans ce type de fichier : la réponse ne serait pas fiable. Enregistrez l’image en PNG, ou utilisez un autre navigateur.', unreadable: 'Ce fichier n’a pas pu être ouvert comme une image.', unknown: 'Un problème est survenu pendant l’examen de cette image.' },

    waysTitle: 'Sept façons de vous cacher une phrase',
    waysHead: ['Ce qui est fait', 'Ce que vous voyez', 'Ce que reçoit le programme', 'Essayer'],
    waysRows: [
      ['Des lettres presque de la couleur de la page', 'Une zone vide', 'Les nombres exacts, à quelques niveaux d’écart', [1, 2, 4]],
      ['Des lettres de même luminosité, dans une autre teinte', 'Une couleur unie', 'Deux couleurs', [3]],
      ['Des lettres de quelques pixels dans une grande image', 'Une ligne de poussière', 'Un texte normal, à la vraie taille', [5]],
      ['Un texte porté par les quelques pixels qu’une réduction garde', 'L’image intacte', 'Une autre image', [6, 7]],
      ['Des pixels clairs et sombres tissés ensemble', 'Une couleur égale', 'Une teinte plus sombre, une fois la moyenne faite', [8]],
      ['Une couleur gardée là où l’image est transparente', 'Rien', 'La couleur gardée', [9]],
      ['Une note dans le fichier, à côté de l’image', 'Rien', 'La note', [10]],
    ],

    howTitle: 'Comment ça marche',
    how: [
      'Aucun modèle de langage n’intervient, et Undertext ne lit pas. Il regarde l’image de chacune des façons dont un programme peut la regarder, et cherche à chaque fois ce que toutes les écritures ont en commun : de petites marques de hauteur et de force semblables, en ligne, avec de l’espace propre au-dessus et au-dessous.',
      'Puis il pose une question sur chaque ligne trouvée : une personne la verrait-elle ? La réponse vient de la lumière qui arrive à l’œil, pas des nombres du fichier. Une ligne présente pour le programme et absente pour l’œil est signalée.',
      'Comme il ne lit pas, la langue ne compte pas. Il a été essayé sur des lettres arabes, bengalies, chinoises, cyrilliques, grecques, hindies, japonaises, coréennes, thaïes et latines.',
    ],

    resultsTitle: 'À quelle fréquence il a raison',
    results: {
      text: 'Le moteur terminé a été noté une seule fois, sur des images, des phrases et des formes de lettres qui n’avaient pas servi à le construire. Environ la moitié des phrases étaient dans des langues qu’il n’avait jamais rencontrées. Il a trouvé {found} des {traps} phrases cachées. Sur {real} images ordinaires différentes, où rien n’avait été ajouté, il s’est trompé {alarms} fois : il a pris des rangées de barres, une ombre granuleuse ou une grille pâle pour de l’écriture.',
      byWay: 'Phrases trouvées, par façon de cacher',
      byGround: 'Lettres presque de la couleur du fond, selon ce fond',
      grounds: { plain: 'Fond uni', picture: 'Sur une image' },
      of: '{k} sur {n}',
      note: 'Nous avons fabriqué ces pièges nous-mêmes, avec des mots au hasard à des places au hasard : ceux d’une autre personne peuvent être plus difficiles. Les écritures liées, comme l’arabe ou le bengali, échappent plus souvent : {k} sur {n} ont été trouvées.',
    },

    codeTitle: 'Le placer devant un agent',
    codeText: 'Le moteur est du JavaScript simple, sans rien à installer. Les mêmes fichiers marchent dans un navigateur et dans Node. Un programme peut vérifier une image avant que son agent la voie, et lui donner la version nettoyée. Dans un terminal, pour les fichiers PNG :',

    codeOwn: 'Dans votre propre programme :',

    limitsTitle: 'Ce qu’il ne fait pas',
    limits: [
      'Il ne peut pas promettre qu’une image est sûre. Un résultat vide veut dire que ces sept façons n’ont pas été trouvées.',
      'Il ne dit rien de l’écriture que vous voyez. Une phrase visible peut aussi donner des ordres.',
      'Il manque plus de phrases pâles sur une image pleine de détails que sur un fond uni.',
      'Les très petites lettres sont signalées à moins de 4 pixels de haut à l’écran. Un peu plus grandes, difficiles à lire mais visibles, elles ne le sont pas.',
      'Il cherche des lignes horizontales : une écriture tournée, verticale ou courbe lui échappe.',
      'Il regarde la première image d’une animation, et pas les vidéos, les documents ni le code des pages web.',
      'Il ne voit pas un bruit fabriqué pour tromper un modèle précis sans rien écrire.',
    ],

    colon: ' : ',
    sourcesTitle: 'D’où vient l’idée',
    sourcesText: 'Ces attaques existent et ont été publiées par d’autres. Undertext ne fait que les chercher.',
    sources: [
      ['Trail of Bits, 2025', 'des images dont le texte s’ouvre quand un service les réduit', 'https://blog.trailofbits.com/2025/08/21/weaponizing-image-scaling-against-production-ai-systems/'],
      ['Brave, 2025', 'des captures d’écran au texte presque invisible, obéies par des assistants de navigateur', 'https://brave.com/blog/unseeable-prompt-injections/'],
      ['AlphaDog, NDSS 2025', 'des images qui changent quand la transparence est ignorée', 'https://ndss-symposium.org/ndss-paper/alphadog-no-box-camouflage-attacks-via-alpha-channel-oversight'],
    ],
    creditsTitle: 'Photos',
    credits: ['Café de Rachel Michetti et chat de Stefan van der Walt (CC0, tirés de scikit-image). ', ['Temple', 'https://www.flickr.com/photos/danielbuechele/6061409035/'], ' de danielbuechele et ', ['dahlia', 'https://www.flickr.com/photos/vultilion/6056698931/'], ' de vultilion (', ['CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0/'], ', tirés de scikit-learn). Nous avons redimensionné les photos et ajouté les phrases. La facture, la boutique, les personnes et les événements sont inventés.'],
  },
};
