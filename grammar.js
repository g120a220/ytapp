'use strict';
/* 口語常用句型：[代號, 名稱, 比對, 說明, [[中文, 英文], [中文, 英文]]]。例句是自己寫的，不是影片內容。 */
const PP="(?:been|done|gone|seen|made|had|got|gotten|taken|given|known|come|become|found|told|said|heard|left|lost|met|put|run|written|thought|bought|brought|kept|felt|chosen|spent|won|worked|\\w{3,}ed)";
const IRR="(?:saw|went|did|came|made|got|took|told|said|had|knew|thought|found|left|met|gave|felt|\\w{3,}ed)";
const GRAMMAR=[
['usedto','used to：以前常',/\b(?<!(?:'m|’m|am|is|are|get|got|getting|was|were|'s|'re) )used to \w+/i,'以前常做、現在不做了。後面接原形動詞。',[['我以前常喝咖啡。','I used to drink coffee.'],['她以前在台中上班。','She used to work in Taichung.']]],
['beused','be used to：習慣了',/\b(?:am|is|are|was|were|get|got|getting|'m|’m|'re|’re|'s|’s) (?:\w+ )?used to (?:\w+ing|it|this|that|these|those|the|a|my|your|his|her|our|their|being|people|you|them)\b/i,'已經習慣某事。後面接名詞或 Ving，不接原形。',[['我習慣早起了。',"I'm used to getting up early."],['你會習慣的。',"You'll get used to it."]]],
['pthave','would/should have：早該、本來會',new RegExp("\\b(?:would|should|could|might|must)(?:n't|n’t| not)?(?:'ve|’ve| have) (?:\\w+ly |never |just |already )?"+PP+"\\b",'i'),'講過去沒發生的事或對過去的推測。have 後面接過去分詞。',[['我應該先問的。','I should have asked first.'],['你可以跟我說的。','You could have told me.']]],
['if2','If + 過去式, would：假設',/\bif\b.*\b(?:would|could|'d|’d)\b|\b(?:would|could)\b.*\bif\b/i,'講不是真的或不太可能的事。If 句用過去式，另一句用 would。',[['如果我有時間，我會去。','If I had time, I would go.'],['如果你是我，你會怎麼做？','What would you do if you were me?']]],
['perfcont','have been Ving：一直到現在',/\b(?:have|has|had|'ve|’ve)\b (?:\w+ )?been \w+ing\b/i,'從以前開始、現在還在做，強調持續。',[['我學英文學三年了。',"I've been learning English for three years."],['你最近在忙什麼？','What have you been doing lately?']]],
['perfect','have + 過去分詞：到現在為止',new RegExp("\\b(?:have|has|haven't|hasn't|i've|you've|we've|they've|i’ve|you’ve|we’ve|they’ve)\\b (?:(?:i|you|we|they|he|she|it) )?(?:(?!to\\b)\\w+ )?(?:eaten|"+PP.slice(3)+"\\b",'i'),'講經驗或到現在的結果，不說明確時間。有 yesterday 這類時間就用過去式。',[['我去過日本兩次。',"I've been to Japan twice."],['你吃過了嗎？','Have you eaten yet?']]],
['wonder','I was wondering：客氣地問',/\bwondering (?:if|whether|what|how|when|where)\b/i,'比 Can you 客氣。if 後面用直述句的順序，不倒裝。',[['想請問你明天有沒有空。','I was wondering if you were free tomorrow.'],['想請問這個怎麼運作。','I was wondering how this works.']]],
['embedq','句中的問句不倒裝',/\b(?:know|tell me|remember|understand|see|explain|figure out) (?:what|how|where|why|when|who)\b/i,'問句放進另一句裡，主詞在動詞前面：where he is，不是 where is he。',[['我不知道他在哪裡。',"I don't know where he is."],['你可以告訴我這是什麼意思嗎？','Can you tell me what this means?']]],
['supposed','be supposed to：應該、本來要',/\bsupposed to\b/i,'照規定或計畫應該做。過去式常表示結果沒做到。',[['我應該九點到。',"I'm supposed to be there at nine."],['本來應該很簡單的。','It was supposed to be easy.']]],
['endup','end up Ving：結果變成',/\b(?:end|ends|ended|ending) up\b/i,'最後變成某個結果，通常不是原本計畫的。後面接 Ving。',[['結果我們留在家裡。','We ended up staying home.'],['他最後買了兩個。','He ended up buying two.']]],
['makesb','make/let/help 某人 + 原形',/\b(?:make|makes|made|making|let|lets|help|helps|helped) (?:me|you|him|her|us|them|people|it) (?!to\b)[a-z]+\b/i,'make、let 後面的第二個動詞用原形，不加 to。',[['這讓我想到我媽。','This makes me think of my mom.'],['讓我看一下。','Let me take a look.']]],
['asas','as … as：一樣',/\bas \w+(?: \w+)? as\b/i,'兩件事程度一樣。中間放原形，不放比較級。',[['沒有看起來那麼難。',"It's not as hard as it looks."],['越快越好。','As soon as possible.']]],
['comp','比較級 + than',/\b(?:more (?!so\b)\w+|less \w+|(?!rather|other|whether)\w+er|better|worse) than\b/i,'兩者比較。短的字加 er，長的字前面放 more，不能兩個一起用。',[['這個比我想的貴。',"It's more expensive than I thought."],['今天比昨天冷。',"It's colder than yesterday."]]],
['passive','被動：be + 過去分詞',/\b(?:is|are|was|were|be|been|being) (?:\w+ly )?(?!beloved|tired|excited|interested|scared|married|bored|worried|supposed|confused|surprised|used to)(?:made|done|built|given|taken|called|known|told|used(?! to)|based|born|\w{3,}ed)\b(?! to be)/i,'重點在被做的東西，不在誰做的。',[['這是在台灣做的。','It was made in Taiwan.'],['會議取消了。','The meeting was canceled.']]],
['relative','who / that / which：補充說明',/\b(?:people|person|guy|girl|man|woman|thing|things|one|something|someone|place|friend|friends|company) (?:who|that|which|where)\b/i,'先講名詞，後面再補充是哪一個。中文的說明在前面，英文放後面。',[['我有個朋友住在日本。','I have a friend who lives in Japan.'],['這是我想要的東西。','This is something that I want.']]],
['whatis','What … is：重點是',/\bwhat (?:i|you|we|they|he|she) (?:\w+ ){1,4}(?:is|was)\b/i,'先吊一下，再說重點，口語很常用。',[['我想說的是，要有耐心。','What I want to say is, be patient.'],['我需要的是時間。','What I need is time.']]],
['gerund','動詞 + Ving',/\b(?:enjoy|enjoyed|keep|kept|stop|stopped|finish|finished|mind|avoid|started|love|hate|spent \w+(?: \w+)?|spend \w+(?: \w+)?) \w{2,}ing\b/i,'enjoy、keep、finish、mind 後面接 Ving，不接 to。',[['我一直忘記。','I keep forgetting.'],['你介意開窗嗎？','Do you mind opening the window?']]],
['feellike','feel like：覺得、想要',/\b(?:feel|feels|felt) like\b/i,'接句子是「覺得」，接 Ving 是「想做」。',[['我覺得他沒在聽。',"I feel like he's not listening."],['我不想出門。',"I don't feel like going out."]]],
['gonna','be going to / gonna：打算',/\b(?:gonna|going to (?!the\b|a\b|my\b|school\b|work\b|bed\b)\w+)/i,'已經決定要做的事。口語常唸成 gonna，寫正式文件不用。',[['我打算試試看。',"I'm going to try it."],['會沒事的。',"It's going to be fine."]]],
['wantsb','want / ask / tell 某人 to 做',/\b(?:want|wants|wanted|ask|asked|tell|told|need|needed) (?:me|you|him|her|us|them|people) to \w+/i,'要別人做事：某人放中間，後面用 to。不說 want that。',[['你要我幫忙嗎？','Do you want me to help?'],['她叫我等一下。','She told me to wait.']]],
['itsadj','It is … to：做某事很…',/\bit(?:'s|’s| is| was) (?:\w+ )?(?:hard|easy|important|nice|good|great|difficult|better|fun|possible|impossible) to\b/i,'真正的主詞是後面的 to，前面先放 it。',[['要跟上很難。',"It's hard to keep up."],['很高興見到你。',"It's nice to meet you."]]],
['might','might / may：也許',/\b(?:might|may) (?!be a\b)(?:not )?\w+\b(?<!have)/i,'不確定時用，比直接說 is、will 保留。後面接原形。',[['我可能會晚到。','I might be late.'],['可能會下雨。','It might rain.']]],
['past','講過去要用過去式',new RegExp("\\b(?:i|he|she|we|they) (?:\\w+ly )?"+IRR+"\\b",'i'),'中文動詞不變，英文講過去的事每個動詞都要換過去式。',[['我昨天見到他。','I met him yesterday.'],['我們走了很久。','We walked for a long time.']]],
];
/* 一句最多標兩個，越前面越值得學 */
const grammarOf=t=>{const a=GRAMMAR.filter(g=>g[2].test(t)).map(g=>g[0]);return a.filter(g=>!(g==='perfect'&&a.includes('pthave')||g==='if2'&&a.includes('wonder'))).slice(0,2)};
const G=Object.fromEntries(GRAMMAR.map(g=>[g[0],{name:g[1],tip:g[3],ex:g[4]}]));
if(typeof module!=='undefined')module.exports={grammarOf,GRAMMAR};
