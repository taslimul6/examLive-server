import { builder } from '../qh.js';

const E = builder('english-1st');

export const ENG1 = [
  // ch-01 Seen Comprehension (passage-based, Bangladesh contexts)
  E('ch-01', 'Reading', "Passage: 'The Sundarbans, in southwestern Bangladesh, is the largest mangrove forest in the world. It is home to the Royal Bengal Tiger.' — Where is the Sundarbans located?", 'Southwestern Bangladesh', ['Northern Bangladesh', 'Eastern Bangladesh', 'Central Bangladesh'], 'Stated directly in the first sentence.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'The Sundarbans, in southwestern Bangladesh, is the largest mangrove forest in the world. It is home to the Royal Bengal Tiger.' — Which animal lives there?", 'Royal Bengal Tiger', ['Asian Elephant', 'Snow Leopard', 'Black Bear'], 'Second sentence.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'On 21 February 1952, students in Dhaka protested for Bangla to be a state language. Several were killed.' — Why did the students protest?", 'To make Bangla a state language', ['For higher salaries', 'For a new university', 'Against taxes'], 'The passage states the purpose.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'On 21 February 1952, students in Dhaka protested for Bangla to be a state language. Several were killed.' — The word 'protested' is closest in meaning to ___.", 'objected publicly', ['celebrated', 'ignored', 'travelled'], 'To protest is to show disapproval openly.'),
  E('ch-01', 'Reading', "Passage: 'Rivers are the lifeline of Bangladesh. They provide water for farming and a means of transport, but also cause floods in the monsoon.' — Which is mentioned as a use of rivers?", 'Transport', ['Mining', 'Tourism only', 'Electricity'], 'The passage mentions water for farming and transport.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'Rivers are the lifeline of Bangladesh. They provide water for farming and a means of transport, but also cause floods in the monsoon.' — What is the negative effect of rivers?", 'Floods in the monsoon', ['Droughts', 'Cold waves', 'Cyclones in winter'], 'Last clause.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'Rina wakes at five every morning. She studies for two hours before breakfast and then walks to school.' — When does Rina study?", 'Before breakfast', ['After lunch', 'At night', 'After school'], 'Stated in the passage.', 'easy'),
  E('ch-01', 'Reading', "Passage: 'Rina wakes at five every morning. She studies for two hours before breakfast and then walks to school.' — How does Rina go to school?", 'On foot', ['By bus', 'By rickshaw', 'By bicycle'], "'Walks' means on foot.", 'easy'),
  E('ch-01', 'Reading', "Passage: 'Trees give us oxygen, shade and fruit. Cutting them recklessly causes soil erosion and climate change.' — What is the main idea?", 'Trees are valuable and should be protected', ['Fruits are tasty', 'Climate change is natural', 'Soil is useless'], 'The passage stresses benefits of trees and harms of cutting them.'),
  E('ch-01', 'Reading', "Passage: 'Trees give us oxygen, shade and fruit. Cutting them recklessly causes soil erosion and climate change.' — The word 'recklessly' means ___.", 'carelessly', ['slowly', 'carefully', 'legally'], 'Reckless = without thinking about consequences.'),

  // ch-02 Unseen Comprehension
  E('ch-02', 'Unseen', "Read: 'Karim sold vegetables in the market. Though poor, he saved a little each day. After years, he bought a small shop.' — What did Karim finally buy?", 'A small shop', ['A house', 'A car', 'A farm'], 'Final sentence.', 'easy'),
  E('ch-02', 'Unseen', "Read: 'Karim sold vegetables in the market. Though poor, he saved a little each day. After years, he bought a small shop.' — Which quality is shown by Karim?", 'Thrift and patience', ['Laziness', 'Greed', 'Anger'], 'He saved daily over years.'),
  E('ch-02', 'Unseen', "Read: 'The moon has no light of its own. It shines because it reflects the light of the sun.' — Why does the moon shine?", 'It reflects sunlight', ['It produces light', 'It burns gas', 'It is near stars'], 'Second sentence.', 'easy'),
  E('ch-02', 'Unseen', "Read: 'The moon has no light of its own. It shines because it reflects the light of the sun.' — The word 'reflects' means ___.", 'throws back', ['absorbs', 'creates', 'hides'], 'To reflect light is to bounce it back.'),
  E('ch-02', 'Unseen', "Read: 'Mina forgot her umbrella. It started to rain heavily on her way home, and she got completely wet.' — What can we infer?", 'Mina walked in the rain', ['Mina was at home', 'It was sunny', 'Mina took a taxi'], 'She got wet on her way home.'),
  E('ch-02', 'Unseen', "Read: 'Reading is to the mind what exercise is to the body.' — The sentence compares ___.", 'reading and exercise', ['mind and body', 'books and sports', 'sleep and food'], 'It makes an analogy.'),
  E('ch-02', 'Unseen', "Read: 'Water covers about seventy-one percent of the Earth, but only three percent of it is fresh.' — What is most of Earth's water?", 'Not fresh', ['Fresh', 'Frozen only', 'Underground only'], 'Only 3% is fresh, so most is not.'),
  E('ch-02', 'Unseen', "Read: 'Tania was nervous before the exam. She took a deep breath and began to write calmly.' — How did Tania feel after taking a deep breath?", 'Calmer', ['More afraid', 'Angry', 'Sleepy'], "'Calmly' shows she calmed down."),
  E('ch-02', 'Unseen', "Read: 'Honey bees collect nectar from flowers and turn it into honey in their hives.' — What do bees make from nectar?", 'Honey', ['Wax only', 'Sugar', 'Milk'], 'Stated directly.', 'easy'),
  E('ch-02', 'Unseen', "Read: 'Though the road was long and dark, Arif continued walking because he had promised to reach home by midnight.' — Why did Arif continue walking?", 'He had made a promise', ['He liked the dark', 'He was lost', 'He wanted to exercise'], 'Reason clause with because.'),

  // ch-03 Synonyms
  E('ch-03', 'Synonyms', "Synonym of 'abundant':", 'plentiful', ['scarce', 'tiny', 'rare'], 'Abundant = existing in large quantities.'),
  E('ch-03', 'Synonyms', "Synonym of 'brave':", 'courageous', ['timid', 'weak', 'lazy'], 'Both mean not afraid.', 'easy'),
  E('ch-03', 'Synonyms', "Synonym of 'huge':", 'enormous', ['small', 'narrow', 'light'], 'Very large.', 'easy'),
  E('ch-03', 'Synonyms', "Synonym of 'rapid':", 'swift', ['slow', 'dull', 'late'], 'Quick.', 'easy'),
  E('ch-03', 'Synonyms', "Synonym of 'conceal':", 'hide', ['reveal', 'show', 'expose'], 'To keep out of sight.'),
  E('ch-03', 'Synonyms', "Synonym of 'diligent':", 'hardworking', ['careless', 'idle', 'rude'], 'Showing steady effort.'),
  E('ch-03', 'Synonyms', "Synonym of 'genuine':", 'authentic', ['fake', 'false', 'artificial'], 'Real.'),
  E('ch-03', 'Synonyms', "Synonym of 'purchase':", 'buy', ['sell', 'steal', 'give'], 'To acquire for money.', 'easy'),
  E('ch-03', 'Synonyms', "Synonym of 'vital':", 'essential', ['trivial', 'optional', 'minor'], 'Absolutely necessary.'),
  E('ch-03', 'Synonyms', "Synonym of 'frugal':", 'thrifty', ['wasteful', 'greedy', 'generous'], 'Careful with money.'),

  // ch-04 Antonyms
  E('ch-04', 'Antonyms', "Antonym of 'ancient':", 'modern', ['old', 'historic', 'antique'], 'Ancient = very old; modern = current.', 'easy'),
  E('ch-04', 'Antonyms', "Antonym of 'expand':", 'contract', ['grow', 'spread', 'extend'], 'Expand = become larger.'),
  E('ch-04', 'Antonyms', "Antonym of 'generous':", 'stingy', ['kind', 'giving', 'noble'], 'Unwilling to give.'),
  E('ch-04', 'Antonyms', "Antonym of 'victory':", 'defeat', ['triumph', 'success', 'win'], 'Opposite outcomes.', 'easy'),
  E('ch-04', 'Antonyms', "Antonym of 'accept':", 'reject', ['receive', 'take', 'welcome'], 'Opposite in meaning.', 'easy'),
  E('ch-04', 'Antonyms', "Antonym of 'optimistic':", 'pessimistic', ['hopeful', 'positive', 'cheerful'], 'Expecting the worst.'),
  E('ch-04', 'Antonyms', "Antonym of 'transparent':", 'opaque', ['clear', 'visible', 'thin'], 'Cannot be seen through.'),
  E('ch-04', 'Antonyms', "Antonym of 'temporary':", 'permanent', ['brief', 'short', 'passing'], 'Lasting forever.', 'easy'),
  E('ch-04', 'Antonyms', "Antonym of 'arrival':", 'departure', ['entry', 'coming', 'approach'], 'Arriving vs leaving.', 'easy'),
  E('ch-04', 'Antonyms', "Antonym of 'scarce':", 'plentiful', ['rare', 'little', 'few'], 'Scarce = in short supply.'),

  // ch-05 Word Meaning & Right Word Choice
  E('ch-05', 'Right Word', 'The medicine had no ___ on him.', 'effect', ['affect', 'affects', 'afflict'], 'Effect is a noun (result); affect is a verb.'),
  E('ch-05', 'Right Word', 'The school ___ gave a speech.', 'principal', ['principle', 'principel', 'prince'], 'Principal = head of school.'),
  E('ch-05', 'Right Word', 'Everyone came ___ Rina.', 'except', ['accept', 'expect', 'excerpt'], "Except = excluding."),
  E('ch-05', 'Right Word', "Don't ___ your keys.", 'lose', ['loose', 'loss', 'lost'], 'Lose = misplace; loose = not tight.'),
  E('ch-05', 'Right Word', 'He bought paper from the ___ shop.', 'stationery', ['stationary', 'stationeries', 'station'], 'Stationery = writing materials.'),
  E('ch-05', 'Right Word', 'Please be ___ in the library.', 'quiet', ['quite', 'quit', 'quiz'], 'Quiet = silent.', 'easy'),
  E('ch-05', 'Right Word', 'She gave me a ___ on my dress.', 'compliment', ['complement', 'complain', 'compliance'], 'Compliment = praise.'),
  E('ch-05', 'Right Word', 'He asked for my ___ on the matter.', 'advice', ['advise', 'advices', 'advisor'], 'Advice (noun), advise (verb).'),
  E('ch-05', 'Word Meaning', "'Ambiguous' means ___.", 'unclear', ['obvious', 'strong', 'tiny'], 'Open to more than one meaning.'),
  E('ch-05', 'Word Meaning', "'Reluctant' means ___.", 'unwilling', ['eager', 'ready', 'delighted'], 'Hesitant to do something.'),

  // ch-06 Cloze Test
  E('ch-06', 'Cloze', "Fill in: 'Bangladesh is a land ___ rivers.'", 'of', ['on', 'at', 'with'], 'A land of rivers.', 'easy'),
  E('ch-06', 'Cloze', "Fill in: 'The Padma Bridge connects the southwest ___ the rest of the country.'", 'with', ['by', 'for', 'at'], 'Connect ... with.'),
  E('ch-06', 'Cloze', "Fill in: 'Education is the ___ of progress.'", 'key', ['door', 'wall', 'end'], 'Common collocation: key to progress.'),
  E('ch-06', 'Cloze', "Fill in: 'He worked hard; ___, he passed.'", 'therefore', ['but', 'although', 'unless'], 'Result.'),
  E('ch-06', 'Cloze', "Fill in: 'She is ___ honest girl.'", 'an', ['a', 'the', 'some'], 'Vowel sound.', 'easy'),
  E('ch-06', 'Cloze', "Fill in: 'We should keep our environment ___.'", 'clean', ['clear', 'cleanly', 'cleaning'], 'Adjective after keep.', 'easy'),
  E('ch-06', 'Cloze', "Fill in: 'The flood ___ thousands of homes last year.'", 'destroyed', ['destroy', 'destroys', 'destroying'], 'Past tense.'),
  E('ch-06', 'Cloze', "Fill in: 'A healthy mind lives in a ___ body.'", 'healthy', ['health', 'heal', 'healer'], 'Proverb.', 'easy'),
  E('ch-06', 'Cloze', "Fill in: 'Please ___ me the way to the station.'", 'show', ['shows', 'showing', 'shown'], 'Please + base verb.', 'easy'),
  E('ch-06', 'Cloze', "Fill in: 'Many tourists visit Cox's Bazar ___ its long sea beach.'", 'for', ['to', 'by', 'at'], 'Reason: for its beach.'),

  // ch-07 Information Transfer
  E('ch-07', 'Information Transfer', "Table: Sales — 2019: 100 units; 2020: 150 units; 2021: 200 units. By how much did sales rise from 2019 to 2021?", '100%', ['50%', '200%', '25%'], '(200−100)/100 = 100%.'),
  E('ch-07', 'Information Transfer', "Table: Sales — 2019: 100; 2020: 150; 2021: 200. In which year was the sale highest?", '2021', ['2019', '2020', 'All equal'], '200 is the highest.', 'easy'),
  E('ch-07', 'Information Transfer', "Chart: Students — Class 11: 40, Class 12: 60. What is the total?", '100', ['80', '120', '60'], '40 + 60.', 'easy'),
  E('ch-07', 'Information Transfer', "Bar chart: Rice 50 kg, Wheat 30 kg, Maize 20 kg. Which crop is the least?", 'Maize', ['Rice', 'Wheat', 'All same'], '20 kg is smallest.', 'easy'),
  E('ch-07', 'Information Transfer', "A flowchart: Wake up → Wash → Eat → Go to school. What comes after 'Eat'?", 'Go to school', ['Wash', 'Wake up', 'Sleep'], 'Follow the arrows.', 'easy'),
  E('ch-07', 'Information Transfer', "Timetable: Bus A leaves at 8:00 and takes 2 hours. When does it arrive?", '10:00', ['9:00', '11:00', '8:30'], '8:00 + 2 hours.', 'easy'),
  E('ch-07', 'Information Transfer', "Pie chart: Rent 40%, Food 30%, Savings 30%. What percent is Food + Savings?", '60%', ['40%', '30%', '70%'], '30% + 30%.'),
  E('ch-07', 'Information Transfer', "Graph: Temperature — Mon 30°C, Tue 32°C, Wed 28°C. Which day was the coldest?", 'Wednesday', ['Monday', 'Tuesday', 'All the same'], '28°C is lowest.', 'easy'),
  E('ch-07', 'Information Transfer', "Table: Population (million) — A: 10, B: 25, C: 15. Which city has the largest population?", 'B', ['A', 'C', 'A and C equal'], '25 is largest.', 'easy'),
  E('ch-07', 'Information Transfer', "Chart: Boys 45%, Girls 55% in a school. Which statement is true?", 'There are more girls than boys', ['There are more boys', 'Boys and girls are equal', 'No girls attend'], '55% > 45%.', 'easy'),

  // ch-08 Rearranging Sentences
  E('ch-08', 'Rearranging', "Arrange: (a) He took a bath. (b) He woke up early. (c) He went to school. (d) He had breakfast.", 'b-a-d-c', ['a-b-c-d', 'b-d-a-c', 'c-b-a-d'], 'Morning routine order.'),
  E('ch-08', 'Rearranging', "Arrange: (a) The seed grew into a plant. (b) A farmer sowed a seed. (c) It rained. (d) The plant gave fruit.", 'b-c-a-d', ['a-b-c-d', 'b-a-c-d', 'c-b-d-a'], 'Sow, rain, grow, fruit.'),
  E('ch-08', 'Rearranging', "Arrange: (a) She opened the book. (b) She entered the library. (c) She read for an hour. (d) She chose a book.", 'b-d-a-c', ['a-b-c-d', 'b-a-d-c', 'd-b-a-c'], 'Entering → choosing → reading.'),
  E('ch-08', 'Rearranging', "Arrange: (a) He bought a ticket. (b) He reached the station. (c) The train arrived. (d) He boarded the train.", 'b-a-c-d', ['a-b-c-d', 'b-c-a-d', 'c-b-a-d'], 'Logical sequence of travel.'),
  E('ch-08', 'Rearranging', "Arrange: (a) The teacher entered. (b) The students stood up. (c) The bell rang. (d) The class began.", 'c-a-b-d', ['a-c-b-d', 'c-b-a-d', 'a-b-c-d'], 'Bell → teacher → stand → class.'),
  E('ch-08', 'Rearranging', "Arrange: (a) Water turns into vapour. (b) The sun heats the sea. (c) Clouds form. (d) It rains.", 'b-a-c-d', ['a-b-c-d', 'b-c-a-d', 'd-c-b-a'], 'Water cycle.'),
  E('ch-08', 'Rearranging', "Arrange: (a) He took the medicine. (b) He felt sick. (c) He felt better. (d) He saw a doctor.", 'b-d-a-c', ['a-b-c-d', 'b-a-d-c', 'd-b-a-c'], 'Illness to recovery.'),
  E('ch-08', 'Rearranging', "Arrange: (a) She studied hard. (b) She passed the exam. (c) She got admitted to college. (d) She joined a coaching centre.", 'd-a-b-c', ['a-d-b-c', 'a-b-d-c', 'b-a-c-d'], 'Preparation → result → admission.'),
  E('ch-08', 'Rearranging', "Arrange: (a) We thanked the host. (b) We arrived at the party. (c) We ate dinner. (d) We went home.", 'b-c-a-d', ['a-b-c-d', 'b-a-c-d', 'c-b-d-a'], 'Order of a party.'),
  E('ch-08', 'Rearranging', "Arrange: (a) Mix the flour. (b) Add water. (c) Bake the bread. (d) Make the dough.", 'a-b-d-c', ['a-b-c-d', 'b-a-d-c', 'd-a-b-c'], 'Recipe sequence.'),

  // ch-09 Writing: Paragraph
  E('ch-09', 'Paragraph', 'What does the topic sentence of a paragraph do?', 'States the main idea', ['Gives the conclusion only', 'Lists examples', 'Asks a question'], 'It introduces the central idea.', 'easy'),
  E('ch-09', 'Paragraph', 'A good paragraph should have ___ main idea.', 'one', ['two', 'three', 'many'], 'Unity: one central idea.', 'easy'),
  E('ch-09', 'Paragraph', 'The final sentence of a paragraph is usually the ___ sentence.', 'concluding', ['topic', 'supporting', 'opening'], 'It summarizes or closes.', 'easy'),
  E('ch-09', 'Paragraph', 'Which is the best topic sentence for a paragraph on load-shedding?', 'Load-shedding is a serious problem in our country.', ['I like rain.', 'Electricity bills are paid monthly.', 'Mina went to market.'], 'It states the topic and a point of view.'),
  E('ch-09', 'Paragraph', 'Which linking word shows addition?', 'Moreover', ['However', 'Therefore', 'Although'], 'Moreover adds information.'),
  E('ch-09', 'Paragraph', 'Which sentence is irrelevant in a paragraph on "Reading Habit"? (1) Reading improves vocabulary. (2) It increases knowledge. (3) Football is played on grass. (4) It reduces stress.', 'Football is played on grass.', ['It increases knowledge.', 'Reading improves vocabulary.', 'It reduces stress.'], 'It does not support the topic.'),
  E('ch-09', 'Paragraph', 'Supporting sentences give ___.', 'details and examples', ['only the title', 'the question', 'the date'], 'They develop the topic sentence.'),
  E('ch-09', 'Paragraph', 'Which tense is typically used to write a paragraph on "My Daily Routine"?', 'Simple present', ['Past perfect', 'Future perfect', 'Past continuous'], 'Routine actions use simple present.'),
  E('ch-09', 'Paragraph', "'First, ... Then, ... Finally' are used for ___.", 'showing sequence', ['contrast', 'cause', 'comparison'], 'Sequence markers.'),
  E('ch-09', 'Paragraph', 'Coherence in a paragraph means ___.', 'ideas flow logically', ['it is very long', 'it has many words', 'it has no ending'], 'Logical connection of ideas.'),

  // ch-10 Writing: Letter & Email
  E('ch-10', 'Letter', 'Which closing is used when you begin with "Dear Sir"?', 'Yours faithfully', ['Yours sincerely', 'Your friend', 'Love'], 'Dear Sir/Madam → Yours faithfully.'),
  E('ch-10', 'Letter', 'Which closing suits "Dear Mr Rahman"?', 'Yours sincerely', ['Yours faithfully', 'Best wishes always', 'Bye'], 'Named person → Yours sincerely.'),
  E('ch-10', 'Letter', 'An application to the Principal begins with ___.', 'The Principal', ['Dear Friend', 'To whom it may concern only', 'Hi'], 'Formal address.'),
  E('ch-10', 'Letter', 'A letter to a friend is a/an ___ letter.', 'informal', ['formal', 'business', 'official'], 'Personal letters are informal.', 'easy'),
  E('ch-10', 'Letter', 'A letter to the editor begins with ___.', 'To the Editor', ['Dear Friend', 'Hello', 'Respected Teacher'], 'Standard form.'),
  E('ch-10', 'Letter', 'The subject line of a formal letter should be ___.', 'brief and clear', ['very long', 'left blank', 'a full story'], 'It states the purpose in a line.'),
  E('ch-10', 'Email', 'In an email, "Bcc" stands for ___.', 'blind carbon copy', ['big copy', 'basic copy', 'both copy'], 'Recipients are hidden from each other.'),
  E('ch-10', 'Email', 'Which part of an email states its purpose in a few words?', 'Subject', ['Signature', 'Cc', 'Attachment'], 'Subject line.', 'easy'),
  E('ch-10', 'Email', 'Which greeting is suitable in a formal email to your teacher?', 'Dear Sir,', ['Hey,', 'Yo,', 'Hi buddy,'], 'Formal greeting.'),
  E('ch-10', 'Letter', 'The sender\'s address in a formal letter is usually written at the ___.', 'top right', ['bottom left', 'middle', 'bottom right'], 'Standard layout.'),

  // ch-11 Writing: Report, Story & Dialogue
  E('ch-11', 'Report', 'A news report is usually written in the ___ tense.', 'past', ['future', 'present perfect only', 'imperative'], 'It tells what happened.'),
  E('ch-11', 'Report', "Which is a good headline for a report on a road accident?", 'Three Injured in Dhaka Road Crash', ['A Story of Roads', 'My Day Out', 'Ode to the Road'], 'Short, factual and specific.'),
  E('ch-11', 'Report', 'A report should answer ___.', 'who, what, when, where, why', ['only who', 'only when', 'only why'], 'The five Ws.'),
  E('ch-11', 'Report', 'The writer of a newspaper report is called a ___.', 'reporter', ['editor only', 'reader', 'printer'], 'A reporter gathers and writes news.', 'easy'),
  E('ch-11', 'Story', 'A story generally has ___.', 'a beginning, middle and end', ['only a title', 'only dialogue', 'only a moral'], 'Basic structure.', 'easy'),
  E('ch-11', 'Story', 'The lesson at the end of a story is called its ___.', 'moral', ['plot', 'setting', 'climax'], 'Moral = message.', 'easy'),
  E('ch-11', 'Story', 'The highest point of tension in a story is the ___.', 'climax', ['setting', 'moral', 'title'], 'Climax.'),
  E('ch-11', 'Dialogue', "In writing a dialogue, speakers' names are written ___.", 'before their lines, followed by a colon', ['in the middle', 'at the end only', 'never'], 'Rahim: ...'),
  E('ch-11', 'Dialogue', 'A dialogue between two friends should be ___.', 'in simple, conversational language', ['in legal language', 'in very formal language', 'in poetry'], 'Natural tone.'),
  E('ch-11', 'Dialogue', 'Which punctuation suits a question in a dialogue?', 'Question mark', ['Full stop only', 'Colon only', 'Semicolon'], 'Questions end with ?', 'easy'),
];
