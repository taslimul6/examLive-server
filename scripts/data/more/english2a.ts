import { builder } from '../qh.js';

const E = builder('english-2nd');

export const ENG2_A = [
  // ch-01 Parts of Speech
  E('ch-01', 'Parts of Speech', "'Beautiful' is a/an ___.", 'adjective', ['noun', 'adverb', 'verb'], 'It describes a noun.', 'easy'),
  E('ch-01', 'Parts of Speech', "In 'She sings beautifully', the word 'beautifully' is a/an ___.", 'adverb', ['adjective', 'noun', 'preposition'], 'It modifies the verb sings.', 'easy'),
  E('ch-01', 'Parts of Speech', "'Honesty' is a/an ___ noun.", 'abstract', ['common', 'proper', 'collective'], 'Honesty is a quality, so it is abstract.', 'easy'),
  E('ch-01', 'Parts of Speech', "'Alas!' is a/an ___.", 'interjection', ['conjunction', 'adverb', 'preposition'], 'It expresses sudden feeling.', 'easy'),
  E('ch-01', 'Parts of Speech', "In 'He ran fast and won', 'and' is a ___.", 'conjunction', ['preposition', 'adverb', 'pronoun'], 'It joins two verbs.', 'easy'),
  E('ch-01', 'Parts of Speech', "'The team is winning.' — 'team' is a ___ noun.", 'collective', ['material', 'abstract', 'proper'], 'A team is a group of people.'),
  E('ch-01', 'Parts of Speech', "'Gold' is a ___ noun.", 'material', ['abstract', 'collective', 'proper'], 'Names of substances are material nouns.'),
  E('ch-01', 'Parts of Speech', "In 'The book is under the table', 'under' is a ___.", 'preposition', ['adverb', 'conjunction', 'adjective'], 'It shows position, followed by a noun phrase.', 'easy'),
  E('ch-01', 'Parts of Speech', "In 'Walking is good for health', 'Walking' is a ___.", 'gerund', ['participle', 'finite verb', 'adverb'], 'A verb form ending in -ing used as a noun.'),
  E('ch-01', 'Parts of Speech', "'Who' in 'Who is he?' is a/an ___ pronoun.", 'interrogative', ['relative', 'reflexive', 'demonstrative'], 'It is used to ask a question.'),

  // ch-02 Articles
  E('ch-02', 'Articles', 'He is ___ honest man.', 'an', ['a', 'the', 'no article'], "'Honest' starts with a vowel sound (silent h)."),
  E('ch-02', 'Articles', 'She studies at ___ university.', 'a', ['an', 'the', 'no article'], "'University' begins with a /ju/ consonant sound."),
  E('ch-02', 'Articles', '___ sun rises in the east.', 'The', ['A', 'An', 'No article'], 'Unique things take the.', 'easy'),
  E('ch-02', 'Articles', 'He plays ___ guitar well.', 'the', ['a', 'an', 'no article'], 'The is used with musical instruments.'),
  E('ch-02', 'Articles', 'I waited for ___ hour.', 'an', ['a', 'the', 'no article'], "'Hour' has a silent h."),
  E('ch-02', 'Articles', 'He is ___ European.', 'a', ['an', 'the', 'no article'], "'European' begins with a /j/ sound."),
  E('ch-02', 'Articles', '___ Himalayas are in Asia.', 'The', ['A', 'An', 'No article'], 'Names of mountain ranges take the.'),
  E('ch-02', 'Articles', 'I like ___ tea.', 'no article', ['a', 'an', 'the'], 'General uncountable nouns take no article.'),
  E('ch-02', 'Articles', 'He holds ___ M.A. degree.', 'an', ['a', 'the', 'no article'], "'M' is pronounced 'em' — vowel sound."),
  E('ch-02', 'Articles', 'She is ___ one-eyed woman.', 'a', ['an', 'the', 'no article'], "'One' begins with a /w/ sound."),

  // ch-03 Determiners & Quantifiers
  E('ch-03', 'Quantifiers', 'There is ___ water left, so we cannot drink.', 'little', ['a little', 'few', 'a few'], 'Little = almost none (uncountable).'),
  E('ch-03', 'Quantifiers', 'He has ___ friends, so he feels lonely.', 'few', ['a few', 'little', 'much'], 'Few = almost none (countable).'),
  E('ch-03', 'Quantifiers', 'How ___ money do you have?', 'much', ['many', 'few', 'several'], 'Money is uncountable.'),
  E('ch-03', 'Quantifiers', 'Each of the boys ___ a book.', 'has', ['have', 'are having', 'were'], 'Each takes a singular verb.'),
  E('ch-03', 'Quantifiers', 'Neither of the boys ___ present.', 'was', ['were', 'are', 'have'], 'Neither is treated as singular.'),
  E('ch-03', 'Quantifiers', 'Every student ___ present today.', 'is', ['are', 'were', 'have'], 'Every + singular noun + singular verb.', 'easy'),
  E('ch-03', 'Quantifiers', "'A few' means ___.", 'some, a small number', ['almost none', 'many', 'a large amount'], 'A few has a positive sense.'),
  E('ch-03', 'Quantifiers', 'Would you like ___ tea?', 'some', ['any', 'many', 'few'], 'Some is used in offers.'),
  E('ch-03', 'Quantifiers', 'I do not have ___ money.', 'any', ['some', 'a few', 'many'], 'Any is used in negative sentences.'),
  E('ch-03', 'Quantifiers', 'Either of the two roads ___ to the village.', 'leads', ['lead', 'are leading', 'have led'], 'Either is singular.'),

  // ch-04 Tense
  E('ch-04', 'Tense', 'She ___ to school every day.', 'goes', ['go', 'is go', 'gone'], 'Habitual action — simple present, third person singular.', 'easy'),
  E('ch-04', 'Tense', 'I ___ reading when he came.', 'was', ['am', 'were', 'have'], 'Past continuous interrupted by a past action.'),
  E('ch-04', 'Tense', 'He has been living here ___ 2010.', 'since', ['for', 'from', 'by'], 'Since + a point in time.'),
  E('ch-04', 'Tense', 'By next year, I ___ graduated.', 'will have', ['will', 'have', 'would'], 'Future perfect.'),
  E('ch-04', 'Tense', 'The sun ___ in the east.', 'rises', ['rose', 'is rising', 'has risen'], 'Universal truth takes simple present.', 'easy'),
  E('ch-04', 'Tense', 'I ___ him yesterday.', 'met', ['meet', 'have met', 'am meeting'], 'Yesterday signals simple past.', 'easy'),
  E('ch-04', 'Tense', 'They ___ football now.', 'are playing', ['play', 'played', 'have played'], "'Now' signals present continuous.", 'easy'),
  E('ch-04', 'Tense', 'We ___ here for ten years.', 'have been living', ['lived', 'live', 'are living'], 'Present perfect continuous with for.'),
  E('ch-04', 'Tense', 'When I reached the station, the train ___.', 'had left', ['has left', 'leaves', 'was leave'], 'Past perfect for the earlier past action.'),
  E('ch-04', 'Tense', "The tense of 'I have finished my work' is ___.", 'present perfect', ['past perfect', 'simple past', 'present continuous'], 'have + past participle.'),

  // ch-05 Subject-Verb Agreement
  E('ch-05', 'Subject-Verb Agreement', 'Neither he nor I ___ present.', 'am', ['is', 'are', 'were'], 'The verb agrees with the nearer subject (I).'),
  E('ch-05', 'Subject-Verb Agreement', 'The news ___ true.', 'is', ['are', 'were', 'have been'], 'News is an uncountable singular noun.', 'easy'),
  E('ch-05', 'Subject-Verb Agreement', 'One of the boys ___ absent.', 'is', ['are', 'were', 'have'], 'One of + plural noun takes a singular verb.'),
  E('ch-05', 'Subject-Verb Agreement', 'Bread and butter ___ my usual breakfast.', 'is', ['are', 'were', 'have'], 'A compound treated as one thing takes a singular verb.'),
  E('ch-05', 'Subject-Verb Agreement', 'Mathematics ___ a difficult subject.', 'is', ['are', 'were', 'have been'], 'Subject names ending in -ics take singular verbs.', 'easy'),
  E('ch-05', 'Subject-Verb Agreement', 'Either you or he ___ wrong.', 'is', ['are', 'am', 'were'], 'Agrees with the nearer subject (he).'),
  E('ch-05', 'Subject-Verb Agreement', 'The number of students ___ increasing.', 'is', ['are', 'were', 'have been'], 'The number of takes a singular verb.'),
  E('ch-05', 'Subject-Verb Agreement', 'A number of students ___ absent.', 'are', ['is', 'was', 'has been'], 'A number of = many; plural verb.'),
  E('ch-05', 'Subject-Verb Agreement', 'Many a man ___ failed.', 'has', ['have', 'are', 'were'], "Many a + singular noun takes a singular verb."),
  E('ch-05', 'Subject-Verb Agreement', 'Each of the girls ___ a prize.', 'got', ['get', 'were got', 'have got'], 'Each takes a singular verb; got fits the past context.'),

  // ch-06 Right Form of Verbs
  E('ch-06', 'Right Form of Verbs', 'He is used to ___ early.', 'getting up', ['get up', 'got up', 'gets up'], "'Be used to' is followed by a gerund."),
  E('ch-06', 'Right Form of Verbs', 'I look forward to ___ you.', 'meeting', ['meet', 'met', 'have met'], "'Look forward to' takes -ing."),
  E('ch-06', 'Right Form of Verbs', 'He avoided ___ the question.', 'answering', ['to answer', 'answer', 'answered'], "'Avoid' is followed by a gerund."),
  E('ch-06', 'Right Form of Verbs', 'She wants ___ a doctor.', 'to become', ['become', 'becoming', 'became'], "'Want' takes to-infinitive."),
  E('ch-06', 'Right Form of Verbs', 'Let him ___ there.', 'go', ['to go', 'going', 'goes'], "'Let' takes bare infinitive."),
  E('ch-06', 'Right Form of Verbs', 'He made me ___.', 'laugh', ['to laugh', 'laughing', 'laughed'], "'Make' takes bare infinitive."),
  E('ch-06', 'Right Form of Verbs', 'I am fond of ___ music.', 'listening to', ['listen to', 'listened to', 'to listen'], 'Preposition + gerund.'),
  E('ch-06', 'Right Form of Verbs', 'It is time ___ home.', 'to go', ['go', 'going', 'went'], "'It is time' + to-infinitive."),
  E('ch-06', 'Right Form of Verbs', 'The boy ___ when I saw him.', 'was crying', ['cries', 'cry', 'has cried'], 'Past continuous.'),
  E('ch-06', 'Right Form of Verbs', 'I cannot help ___ at his jokes.', 'laughing', ['to laugh', 'laugh', 'laughed'], "'Cannot help' + gerund."),

  // ch-07 Modals & Auxiliary Verbs
  E('ch-07', 'Modals', 'He ___ swim across the river.', 'can', ['must', 'should', 'ought'], 'Can expresses ability.', 'easy'),
  E('ch-07', 'Modals', "'May God bless you!' expresses ___.", 'a wish', ['an order', 'ability', 'a habit'], 'May can express a wish.'),
  E('ch-07', 'Modals', 'His car is outside; he ___ be at home.', 'must', ['can', 'will', 'shall'], 'Must expresses strong probability.'),
  E('ch-07', 'Modals', 'When I was young, I ___ run very fast.', 'could', ['can', 'must', 'shall'], 'Past ability.'),
  E('ch-07', 'Modals', 'You ___ smoke here. It is prohibited.', 'must not', ['need not', 'may', 'can'], 'Must not = prohibition.'),
  E('ch-07', 'Modals', "'Would you please help me?' is a ___.", 'polite request', ['command', 'prohibition', 'wish'], 'Would is used for polite requests.'),
  E('ch-07', 'Modals', 'She said she ___ come.', 'would', ['will', 'shall', 'can'], 'Past form of will in reported speech.'),
  E('ch-07', 'Modals', 'You ___ have told me earlier.', 'should', ['will', 'can', 'may'], 'Should have + p.p. = regret/advice not followed.'),
  E('ch-07', 'Modals', 'You ___ worry; everything is fine.', 'need not', ['must', 'ought', 'shall'], 'Need not = not necessary.'),
  E('ch-07', 'Modals', 'How dare you ___ me!', 'speak to', ['speaks to', 'to speak to', 'spoken to'], "'Dare' is followed by a bare infinitive."),

  // ch-08 Preposition
  E('ch-08', 'Preposition', 'He is good ___ English.', 'at', ['in', 'on', 'for'], "'Good at' a subject.", 'easy'),
  E('ch-08', 'Preposition', 'The book is ___ the table.', 'on', ['in', 'at', 'by'], 'Contact with a surface.', 'easy'),
  E('ch-08', 'Preposition', 'He was born ___ 2005.', 'in', ['on', 'at', 'by'], 'In + year.', 'easy'),
  E('ch-08', 'Preposition', "I'll meet you ___ Friday.", 'on', ['in', 'at', 'by'], 'On + day.', 'easy'),
  E('ch-08', 'Preposition', 'She came ___ bus.', 'by', ['in', 'on', 'with'], 'Mode of transport: by bus.', 'easy'),
  E('ch-08', 'Preposition', 'The cat jumped ___ the wall.', 'over', ['at', 'for', 'to'], 'Movement above and across.'),
  E('ch-08', 'Preposition', 'The mango was cut ___ two pieces.', 'into', ['in', 'to', 'by'], 'Into shows division.'),
  E('ch-08', 'Preposition', 'We walked ___ the bridge.', 'across', ['along', 'through', 'among'], 'From one side to the other.'),
  E('ch-08', 'Preposition', 'He is senior ___ me.', 'to', ['than', 'from', 'of'], "Senior/junior/superior take 'to'."),
  E('ch-08', 'Preposition', 'The children are sitting ___ the tree.', 'under', ['over', 'above', 'across'], 'Under = below.', 'easy'),

  // ch-09 Appropriate Preposition
  E('ch-09', 'Appropriate Preposition', 'He is angry ___ me.', 'with', ['to', 'on', 'at'], "Angry with a person, angry at/about a thing."),
  E('ch-09', 'Appropriate Preposition', 'She is proud ___ her son.', 'of', ['with', 'about', 'for'], 'Proud of.', 'easy'),
  E('ch-09', 'Appropriate Preposition', 'He is addicted ___ smoking.', 'to', ['with', 'on', 'for'], 'Addicted to.'),
  E('ch-09', 'Appropriate Preposition', 'The class consists ___ forty students.', 'of', ['in', 'with', 'by'], 'Consist of.'),
  E('ch-09', 'Appropriate Preposition', 'I am looking forward ___ the holidays.', 'to', ['for', 'at', 'on'], 'Look forward to.'),
  E('ch-09', 'Appropriate Preposition', 'He insisted ___ going.', 'on', ['in', 'at', 'for'], 'Insist on.'),
  E('ch-09', 'Appropriate Preposition', 'Nothing can prevent him ___ going.', 'from', ['of', 'to', 'at'], 'Prevent from.'),
  E('ch-09', 'Appropriate Preposition', 'He is married ___ a doctor.', 'to', ['with', 'by', 'for'], 'Married to.'),
  E('ch-09', 'Appropriate Preposition', 'He is responsible ___ the loss.', 'for', ['of', 'with', 'to'], 'Responsible for.'),
  E('ch-09', 'Appropriate Preposition', 'This book differs ___ that one.', 'from', ['to', 'with', 'than'], 'Differ from.'),

  // ch-10 Voice
  E('ch-10', 'Voice', "Change to passive: 'She writes a letter.'", 'A letter is written by her.', ['A letter was written by her.', 'A letter is being written by her.', 'A letter has been written by her.'], 'Simple present → is + p.p.'),
  E('ch-10', 'Voice', "Change to passive: 'The cat killed the rat.'", 'The rat was killed by the cat.', ['The rat is killed by the cat.', 'The rat had killed the cat.', 'The cat was killed by the rat.'], 'Simple past → was + p.p.'),
  E('ch-10', 'Voice', "Change to passive: 'Open the door.'", 'Let the door be opened.', ['The door is opened.', 'The door was opened.', 'Door be open.'], 'Imperative → Let + object + be + p.p.'),
  E('ch-10', 'Voice', "Change to passive: 'They are building a house.'", 'A house is being built by them.', ['A house was built by them.', 'A house is built by them.', 'A house has been built by them.'], 'Present continuous → is/are being + p.p.'),
  E('ch-10', 'Voice', "Change to active: 'The letter was written by him.'", 'He wrote the letter.', ['He writes the letter.', 'He has written the letter.', 'He was writing the letter.'], 'Simple past passive → simple past active.'),
  E('ch-10', 'Voice', "Change to passive: 'He has completed the work.'", 'The work has been completed by him.', ['The work was completed by him.', 'The work is completed by him.', 'The work had been completed by him.'], 'Present perfect → has/have been + p.p.'),
  E('ch-10', 'Voice', "Change to passive: 'Who wrote the poem?'", 'By whom was the poem written?', ['Who was the poem written?', 'Who is the poem written by?', 'By whom the poem is written?'], 'Interrogative with who → By whom + was + subject + p.p.'),
  E('ch-10', 'Voice', "Change to passive: 'Everybody loves him.'", 'He is loved by everybody.', ['He was loved by everybody.', 'He loves everybody.', 'He is being loved.'], 'Simple present → is + p.p.', 'easy'),
  E('ch-10', 'Voice', "Change to passive: 'Do it at once.'", 'Let it be done at once.', ['It is done at once.', 'It was done at once.', 'Do it be done.'], 'Imperative passive uses Let ... be.'),
  E('ch-10', 'Voice', "Change to passive: 'I know him.'", 'He is known to me.', ['He is known by me.', 'He was known to me.', 'He knows me.'], "'Know' takes 'to' in passive."),

  // ch-11 Narration
  E('ch-11', 'Narration', "Indirect: He said, \"I am happy.\"", 'He said that he was happy.', ['He said that I was happy.', 'He said that he is happy.', 'He said that he would be happy.'], 'Present → past; pronoun changes.'),
  E('ch-11', 'Narration', "Indirect: She said, \"I will go.\"", 'She said that she would go.', ['She said that she will go.', 'She said that I would go.', 'She said that she had gone.'], 'will → would.'),
  E('ch-11', 'Narration', "Indirect: He said to me, \"What do you want?\"", 'He asked me what I wanted.', ['He told me what do I want.', 'He asked me what did I want.', 'He said me what I wanted.'], 'Wh-question: say to → ask; no question order.'),
  E('ch-11', 'Narration', "Indirect: He said to me, \"Do you know him?\"", 'He asked me if I knew him.', ['He asked me that I knew him.', 'He asked me if do I know him.', 'He told me if I knew him.'], 'Yes/no question uses if/whether.'),
  E('ch-11', 'Narration', "Indirect: The teacher said, \"The earth moves round the sun.\"", 'The teacher said that the earth moves round the sun.', ['The teacher said that the earth moved round the sun.', 'The teacher said the earth had moved round the sun.', 'The teacher told that the earth moves.'], 'Universal truth: tense does not change.'),
  E('ch-11', 'Narration', "Indirect: He said, \"Alas! I am ruined.\"", 'He exclaimed with sorrow that he was ruined.', ['He said alas that he is ruined.', 'He exclaimed that I was ruined.', 'He asked with sorrow if he was ruined.'], 'Exclamatory sentences use exclaimed with sorrow.'),
  E('ch-11', 'Narration', "Indirect: He said to them, \"Please help me.\"", 'He requested them to help him.', ['He ordered them to help me.', 'He said them to help him.', 'He asked them that help him.'], 'Please → requested.'),
  E('ch-11', 'Narration', "Indirect: The captain said, \"Stand up.\"", 'The captain ordered them to stand up.', ['The captain requested to stand up.', 'The captain said stand up.', 'The captain asked to stand up.'], 'Imperative → ordered/commanded + to-infinitive.'),
  E('ch-11', 'Narration', "Indirect: She said, \"I saw him yesterday.\"", 'She said that she had seen him the previous day.', ['She said that she saw him yesterday.', 'She said that I had seen him the day before.', 'She said that she has seen him the previous day.'], 'Past → past perfect; yesterday → the previous day.'),
  E('ch-11', 'Narration', "Indirect: He said, \"I am writing now.\"", 'He said that he was writing then.', ['He said that he is writing now.', 'He said that he had written then.', 'He said that I was writing then.'], 'now → then; present continuous → past continuous.'),
];
