import { builder } from '../qh.js';

const E = builder('english-2nd');

export const ENG2_B = [
  // ch-12 Sentence Structure & Transformation
  E('ch-12', 'Transformation', "Rewrite using 'so ... that': 'He is too weak to walk.'", 'He is so weak that he cannot walk.', ['He is so weak that he can walk.', 'He is very weak to walk.', 'He is weak so that he walks.'], "too ... to = so ... that ... cannot."),
  E('ch-12', 'Transformation', "Simple form: 'Though he is poor, he is honest.'", 'In spite of his poverty, he is honest.', ['Despite he is poor, he is honest.', 'Because of poverty, he is honest.', 'He is poor and honest too.'], "Though → in spite of + noun."),
  E('ch-12', 'Transformation', "'I know that he is honest.' — The sentence is ___.", 'complex', ['simple', 'compound', 'exclamatory'], 'It has a main clause and a noun clause.'),
  E('ch-12', 'Transformation', "'He worked hard and he succeeded.' — The sentence is ___.", 'compound', ['simple', 'complex', 'interrogative'], 'Two independent clauses joined by and.', 'easy'),
  E('ch-12', 'Transformation', "Simple form: 'As soon as he saw me, he ran away.'", 'On seeing me, he ran away.', ['He saw me and ran away.', 'Seeing he ran away me.', 'When see me, he ran away.'], "As soon as → On + -ing."),
  E('ch-12', 'Transformation', "Exclamatory: 'It is a very hot day.'", 'What a hot day it is!', ['How a hot day it is!', 'What hot day is it!', 'How hot a day is!'], 'What + a + adj + noun + subject + verb.'),
  E('ch-12', 'Transformation', "'No sooner had he come than the bell rang.' = ___", 'As soon as he came, the bell rang.', ['Though he came, the bell rang.', 'Unless he came, the bell rang.', 'If he came, the bell rang.'], 'No sooner ... than = as soon as.'),
  E('ch-12', 'Transformation', "'Rahim is the tallest boy in the class.' (Positive degree)", 'No other boy in the class is as tall as Rahim.', ['Rahim is as tall as other boys.', 'Rahim is taller than no one.', 'Few boys are tall as Rahim.'], 'Superlative → No other ... as ... as.'),
  E('ch-12', 'Transformation', "'Everybody knows him.' (Negative)", 'There is none who does not know him.', ['Nobody does not know him.', 'None knows him.', 'There is none know him.'], 'Affirmative → negative with double negation.'),
  E('ch-12', 'Transformation', "'Open the door.' is a/an ___ sentence.", 'imperative', ['interrogative', 'exclamatory', 'optative'], 'It expresses a command.', 'easy'),

  // ch-13 Conditionals & Clauses
  E('ch-13', 'Conditionals', 'If I ___ rich, I would help you.', 'were', ['am', 'will be', 'have been'], 'Second conditional uses were.'),
  E('ch-13', 'Conditionals', 'If it rains, we ___ at home.', 'will stay', ['would stay', 'stayed', 'have stayed'], 'First conditional.'),
  E('ch-13', 'Conditionals', 'If he had studied, he ___ passed.', 'would have', ['will have', 'would', 'had'], 'Third conditional.'),
  E('ch-13', 'Conditionals', "'Unless you work hard, you will fail.' = ___", 'If you do not work hard, you will fail.', ['If you work hard, you will fail.', 'If you worked hard, you fail.', 'Unless you do not work, you fail.'], 'Unless = if ... not.'),
  E('ch-13', 'Conditionals', 'If I had wings, I ___ fly.', 'would', ['will', 'can', 'did'], 'Unreal present condition.'),
  E('ch-13', 'Clauses', "In 'The boy who won the prize is my brother', 'who won the prize' is a/an ___ clause.", 'adjective', ['noun', 'adverb', 'principal'], 'It modifies the noun boy.'),
  E('ch-13', 'Clauses', "In 'I know where he lives', 'where he lives' is a/an ___ clause.", 'noun', ['adjective', 'adverb', 'main'], 'It is the object of know.'),
  E('ch-13', 'Clauses', "In 'He came when I was out', 'when I was out' is a/an ___ clause.", 'adverb', ['noun', 'adjective', 'principal'], 'It tells the time.'),
  E('ch-13', 'Conditionals', 'I wish I ___ a bird.', 'were', ['am', 'was being', 'will be'], 'Wish + past subjunctive.'),
  E('ch-13', 'Conditionals', 'He talks as if he ___ everything.', 'knew', ['knows', 'will know', 'has known'], 'As if + past subjunctive.'),

  // ch-14 Infinitive, Gerund & Participle
  E('ch-14', 'Infinitive', "In 'To err is human', 'To err' is a/an ___.", 'infinitive', ['gerund', 'participle', 'noun'], 'Infinitive used as the subject.'),
  E('ch-14', 'Gerund', "In 'Seeing is believing', 'Seeing' is a/an ___.", 'gerund', ['infinitive', 'participle', 'adjective'], '-ing form used as a noun.'),
  E('ch-14', 'Participle', "'Hearing the news, he cried.' — 'Hearing' is a ___.", 'present participle', ['gerund', 'infinitive', 'past participle'], 'It modifies the subject he.'),
  E('ch-14', 'Participle', "'Broken' in 'a broken glass' is a ___.", 'past participle', ['gerund', 'present participle', 'infinitive'], 'Past participle used as an adjective.'),
  E('ch-14', 'Gerund', 'I enjoy ___.', 'swimming', ['to swim', 'swim', 'swam'], "'Enjoy' takes a gerund."),
  E('ch-14', 'Infinitive', 'He decided ___ abroad.', 'to go', ['going', 'go', 'gone'], "'Decide' takes to-infinitive."),
  E('ch-14', 'Gerund', 'She is afraid of ___ alone.', 'going', ['go', 'to go', 'went'], 'Preposition + gerund.'),
  E('ch-14', 'Infinitive', 'I saw him ___ the road.', 'cross', ['to cross', 'crossed', 'to crossing'], 'See + object + bare infinitive.'),
  E('ch-14', 'Gerund', 'This book is worth ___.', 'reading', ['to read', 'read', 'being read to'], "'Worth' takes a gerund."),
  E('ch-14', 'Infinitive', "'To have gone' is a ___ infinitive.", 'perfect', ['simple', 'continuous', 'passive'], 'to have + past participle.'),

  // ch-15 Degree & Modifiers
  E('ch-15', 'Degree', 'He is the ___ boy in the class.', 'tallest', ['taller', 'tall', 'more tall'], 'Superlative with the.', 'easy'),
  E('ch-15', 'Degree', 'Rahim is ___ than Karim.', 'taller', ['tallest', 'more tall', 'tall'], 'Comparative with than.', 'easy'),
  E('ch-15', 'Degree', "'She is wiser than any other girl.' (Positive)", 'No other girl is as wise as she.', ['She is as wise as other girls.', 'Few girls are as wise as she.', 'No girl is wiser than she.'], 'Comparative → no other ... as ... as.'),
  E('ch-15', 'Degree', 'This is the ___ of the two books.', 'better', ['best', 'good', 'more good'], 'Between two, use the comparative.'),
  E('ch-15', 'Degree', 'The superlative degree of "good" is ___.', 'best', ['better', 'goodest', 'most good'], 'good → better → best.', 'easy'),
  E('ch-15', 'Degree', "'Gold is more precious than any other metal.' (Superlative)", 'Gold is the most precious of all metals.', ['Gold is most precious metal.', 'Gold is the more precious metal.', 'Gold is precious as all metals.'], 'Comparative → superlative.'),
  E('ch-15', 'Degree', 'He is senior ___ me.', 'to', ['than', 'from', 'of'], "Latin comparatives (senior, junior, superior) take 'to'."),
  E('ch-15', 'Degree', 'My ___ brother is a doctor. (older than me)', 'elder', ['eldest', 'older than', 'oldest'], "'Elder' is used for family members."),
  E('ch-15', 'Degree', "The comparative degree of 'many' is ___.", 'more', ['manier', 'most', 'much'], 'many/much → more → most.'),
  E('ch-15', 'Degree', "'Hari is as clever as Gopal.' — The degree is ___.", 'positive', ['comparative', 'superlative', 'neutral'], 'as ... as marks the positive degree.'),

  // ch-16 Phrases & Idioms
  E('ch-16', 'Idioms', "'A piece of cake' means ___.", 'very easy', ['very sweet', 'a dessert', 'very costly'], 'Something that is easily done.', 'easy'),
  E('ch-16', 'Idioms', "'To break the ice' means ___.", 'to begin a conversation', ['to melt snow', 'to be angry', 'to break something'], 'Start social interaction.'),
  E('ch-16', 'Idioms', "'Once in a blue moon' means ___.", 'very rarely', ['every month', 'often', 'at night'], 'Hardly ever.'),
  E('ch-16', 'Idioms', "'To bite the bullet' means ___.", 'to endure a painful situation bravely', ['to eat fast', 'to be shot', 'to refuse'], 'Face difficulty with courage.'),
  E('ch-16', 'Idioms', "'To cry over spilt milk' means ___.", 'to regret what cannot be undone', ['to waste milk', 'to be hungry', 'to cry loudly'], 'Useless regret.'),
  E('ch-16', 'Idioms', "'To hit the nail on the head' means ___.", 'to say exactly the right thing', ['to hurt oneself', 'to build a house', 'to miss the point'], 'Be exactly right.'),
  E('ch-16', 'Idioms', "'Under the weather' means ___.", 'feeling ill', ['in the rain', 'very happy', 'outdoors'], 'Slightly unwell.'),
  E('ch-16', 'Idioms', "'To spill the beans' means ___.", 'to reveal a secret', ['to waste food', 'to cook', 'to fall'], 'Disclose confidential information.'),
  E('ch-16', 'Idioms', "'To burn the midnight oil' means ___.", 'to study or work late at night', ['to waste oil', 'to light a lamp', 'to sleep early'], 'Work late.'),
  E('ch-16', 'Idioms', "'A blessing in disguise' means ___.", 'a misfortune that turns out well', ['a hidden gift', 'a fake blessing', 'a good wish'], 'Apparent bad luck with a good result.'),

  // ch-17 Connectors
  E('ch-17', 'Connectors', '___ he was ill, he attended the class.', 'Though', ['Because', 'So', 'Unless'], 'Contrast.', 'easy'),
  E('ch-17', 'Connectors', 'He worked hard; ___, he failed.', 'however', ['therefore', 'moreover', 'because'], 'Contrast with a semicolon.'),
  E('ch-17', 'Connectors', 'He is poor ___ honest.', 'but', ['so', 'because', 'or'], 'Contrast.', 'easy'),
  E('ch-17', 'Connectors', 'I stayed at home ___ it was raining.', 'because', ['although', 'unless', 'but'], 'Reason.', 'easy'),
  E('ch-17', 'Connectors', 'Walk fast, ___ you will miss the bus.', 'otherwise', ['moreover', 'therefore', 'besides'], 'Warning.'),
  E('ch-17', 'Connectors', 'Not only he ___ also his sister was present.', 'but', ['and', 'or', 'nor'], 'Not only ... but also.'),
  E('ch-17', 'Connectors', 'She was tired; ___, she kept working.', 'nevertheless', ['therefore', 'thus', 'hence'], 'Contrast.'),
  E('ch-17', 'Connectors', 'Study hard ___ you may pass.', 'so that', ['unless', 'though', 'because'], 'Purpose.'),
  E('ch-17', 'Connectors', 'Hardly had he arrived ___ it began to rain.', 'when', ['than', 'while', 'then'], 'Hardly ... when.'),
  E('ch-17', 'Connectors', 'You will not succeed ___ you work hard.', 'unless', ['if', 'though', 'because'], 'Unless = if not.'),

  // ch-18 Punctuation & Capitalization
  E('ch-18', 'Capitalization', 'Which word must always be capitalized?', 'The first word of a sentence', ['Any noun', 'Every verb', 'Every adjective'], 'Sentences begin with a capital letter.', 'easy'),
  E('ch-18', 'Capitalization', 'Choose the correct sentence.', 'Mr Rahim lives in Dhaka.', ['mr rahim lives in dhaka.', 'Mr rahim lives in dhaka.', 'Mr Rahim lives in dhaka.'], 'Proper nouns take capital letters.', 'easy'),
  E('ch-18', 'Apostrophe', "The plural possessive of 'children' is ___.", "children's", ["childrens'", "childrens", "children"], 'Irregular plurals add apostrophe + s.'),
  E('ch-18', 'Apostrophe', 'The dog wagged ___ tail.', 'its', ["it's", 'its\'', 'their'], "'Its' is the possessive; it's = it is."),
  E('ch-18', 'Punctuation', 'Which sentence is correctly punctuated?', 'Dhaka, the capital of Bangladesh, is a big city.', ['Dhaka the capital of Bangladesh is a big city.', 'Dhaka, the capital of Bangladesh is a big city.', 'Dhaka the capital, of Bangladesh, is a big city.'], 'Non-essential phrases are set off by commas.'),
  E('ch-18', 'Punctuation', 'Which is correct?', 'Where do you live?', ['Where do you live.', 'Where do you live!', 'Where do you live,'], 'Direct questions end with ?', 'easy'),
  E('ch-18', 'Punctuation', 'Which is correct?', 'He asked, "Where are you going?"', ['He asked "where are you going?"', 'He asked, Where are you going?', 'He asked; "Where are you going?"'], 'Use a comma and quotation marks.'),
  E('ch-18', 'Punctuation', 'A semicolon is used to ___.', 'link two closely related independent clauses', ['end a question', 'show surprise', 'show possession'], 'Joins related main clauses.'),
  E('ch-18', 'Punctuation', "'What a lovely day' should end with ___.", 'an exclamation mark', ['a question mark', 'a comma', 'a colon'], 'Exclamatory sentence.', 'easy'),
  E('ch-18', 'Punctuation', 'A colon (:) is used before ___.', 'a list or explanation', ['a question', 'a name', 'a verb'], 'Introduces a list.'),

  // ch-19 Gap Filling
  E('ch-19', 'Gap Filling', 'Rahim is one ___ the best students.', 'of', ['in', 'at', 'from'], 'One of + plural.', 'easy'),
  E('ch-19', 'Gap Filling', 'He ___ his work before the bell rang.', 'had finished', ['finishes', 'has finish', 'finishing'], 'Past perfect before another past action.'),
  E('ch-19', 'Gap Filling', 'She spoke so ___ that everyone could hear her.', 'loudly', ['loud', 'louder', 'loudness'], 'Adverb modifies spoke.'),
  E('ch-19', 'Gap Filling', 'Please ___ the window; it is cold.', 'close', ['closing', 'closed', 'closes'], 'Imperative uses base form.', 'easy'),
  E('ch-19', 'Gap Filling', 'This is the man ___ I met yesterday.', 'whom', ['whose', 'which', 'what'], 'Object relative pronoun for a person.'),
  E('ch-19', 'Gap Filling', 'I have ___ seen such a film.', 'never', ['ever', 'yet', 'already'], 'Negative sense.'),
  E('ch-19', 'Gap Filling', 'She was ___ tired to walk.', 'too', ['very', 'so', 'much'], 'too ... to.', 'easy'),
  E('ch-19', 'Gap Filling', 'We should ___ our elders.', 'respect', ['respected', 'respects', 'respecting'], 'Should + base verb.', 'easy'),
  E('ch-19', 'Gap Filling', 'Water ___ at 100 degrees Celsius.', 'boils', ['boil', 'boiled', 'boiling'], 'Universal truth.', 'easy'),
  E('ch-19', 'Gap Filling', 'He is interested ___ music.', 'in', ['on', 'at', 'for'], 'Interested in.', 'easy'),

  // ch-20 Completing Sentences
  E('ch-20', 'Completing Sentences', 'If you work hard, ___.', 'you will succeed', ['you succeeded', 'you did succeed', 'you have succeeded'], 'First conditional.'),
  E('ch-20', 'Completing Sentences', 'Although he is rich, ___.', 'he is not happy', ['and he is happy', 'so he is happy', 'because he is happy'], 'Contrast.'),
  E('ch-20', 'Completing Sentences', 'Unless you hurry, ___.', 'you will miss the train', ['you catch the train', 'you will catch the train', 'you caught the train'], 'Unless = if not.'),
  E('ch-20', 'Completing Sentences', 'He ran fast so that ___.', 'he could catch the bus', ['he catches the bus', 'he missed the bus', 'the bus catches him'], 'Purpose clause.'),
  E('ch-20', 'Completing Sentences', 'No sooner had he left than ___.', 'it began to rain', ['it rains', 'it will rain', 'it had rained'], 'No sooner ... than.'),
  E('ch-20', 'Completing Sentences', 'As he was ill, ___.', 'he could not attend school', ['he attends school', 'he will attend school', 'he is attending'], 'Reason clause.'),
  E('ch-20', 'Completing Sentences', 'Honesty is ___.', 'the best policy', ['the best policies', 'best policy', 'a best policy of'], 'Proverb.', 'easy'),
  E('ch-20', 'Completing Sentences', 'I wish ___.', 'I were a bird', ['I am a bird', 'I was being a bird', 'I will be a bird'], 'Wish + past subjunctive.'),
  E('ch-20', 'Completing Sentences', 'Not only did he sing but also ___.', 'danced', ['dances', 'he dance', 'dancing'], 'Parallel structure.'),
  E('ch-20', 'Completing Sentences', 'The moment he saw me, ___.', 'he ran away', ['he runs away', 'he will run away', 'he is running away'], 'Past narration.'),

  // ch-21 Translation
  E('ch-21', 'Translation', "'আমি প্রতিদিন স্কুলে যাই।' —", 'I go to school every day.', ['I am going to school every day.', 'I went to school every day.', 'I have gone to school every day.'], 'Habitual action — simple present.', 'easy'),
  E('ch-21', 'Translation', "'সে গতকাল ঢাকা গিয়েছিল।' —", 'He went to Dhaka yesterday.', ['He goes to Dhaka yesterday.', 'He has gone to Dhaka yesterday.', 'He will go to Dhaka yesterday.'], 'Simple past.', 'easy'),
  E('ch-21', 'Translation', "'তুমি কি বই পড়ছ?' —", 'Are you reading a book?', ['Do you read a book?', 'Did you read a book?', 'You are reading a book?'], 'Present continuous question.'),
  E('ch-21', 'Translation', "'পরিশ্রম সফলতার চাবিকাঠি।' —", 'Hard work is the key to success.', ['Hard work is the key of success.', 'Work hard is key to success.', 'Hard work are the key to success.'], 'Key to success.'),
  E('ch-21', 'Translation', "'আমি তাকে দেখিনি।' —", 'I have not seen him.', ['I do not see him.', 'I am not seeing him.', 'I will not see him.'], 'Present perfect negative.'),
  E('ch-21', 'Translation', "'বৃষ্টি পড়ছে।' —", 'It is raining.', ['It rains.', 'It was rain.', 'Rain is falling it.'], 'Present continuous.', 'easy'),
  E('ch-21', 'Translation', "'সে আসবে না।' —", 'He will not come.', ['He does not come.', 'He is not coming.', 'He did not come.'], 'Simple future negative.', 'easy'),
  E('ch-21', 'Translation', "'আমরা বাংলাদেশকে ভালোবাসি।' —", 'We love Bangladesh.', ['We are loving Bangladesh.', 'We loved Bangladesh.', 'We love for Bangladesh.'], 'Simple present.', 'easy'),
  E('ch-21', 'Translation', "'সময় নষ্ট করো না।' —", 'Do not waste time.', ['Not waste time.', 'You not waste time.', 'Don\'t wasting time.'], 'Negative imperative.', 'easy'),
  E('ch-21', 'Translation', "'যদি তুমি আসো, আমি যাব।' —", 'If you come, I shall go.', ['If you came, I shall go.', 'If you come, I went.', 'If you will come, I go.'], 'First conditional.'),
];
