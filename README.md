# To Whom It May Concern

Surat Changmanee  
Computing Through Verbs — VIS 2489  
Harvard Graduate School of Design, Fall 2026  
Instructor: Jenny Rodenhouse

**TRANSLATE, v.** — from the Latin *translatus*, meaning “carried across.” I understand translation not simply as the transfer of meaning between languages, but as the negotiation of meaning across contexts, media, relationships, and systems of value.

As someone who moves between languages, cultures, and professional disciplines, I've become increasingly interested in the translations we perform even when the language itself remains unchanged. The way I articulate an experience to my mother is fundamentally different from the way I articulate that same experience to a friend, a professor, or a prospective employer. Depending on whom I'm addressing, I make decisions about what to preserve, what to omit, what to emphasize, and what might be better left unsaid. What interests me is how much of this labor has become so deeply internalized that we no longer recognize it as translation.

So much of my initial research was concerned with expanding my understanding of what constitutes translation. Roman Jakobson's distinction between intralingual, interlingual, and intersemiotic translation provided a foundation for thinking about translation beyond the movement between languages. Hans Vermeer's Skopos theory introduced the question of purpose and the extent to which the intended recipient influences the production of a translation. I became less interested in whether two expressions were equivalent and more interested in the conditions under which something becomes intelligible to someone else.

A significant turning point in my research was reading Sharon O'Brien's *Translation as Human-Computer Interaction*. Until then, much of my experimentation had been concerned with what happens to information when it is translated. O'Brien prompted me to think more critically about the relationship between the human and the computer, and how that relationship informs the translation itself. I was especially interested in her discussion of cognitive friction. While O'Brien advocates for reducing this friction to better support the translator, I became interested in what might be revealed by deliberately introducing it.

This also led me to reconsider the computational interface as a form of translation in and of itself. The desktop, the folder, and the trash can are familiar metaphors through which we make sense of otherwise abstract computational processes. We have become so accustomed to these translations that we rarely question them. But as computers increasingly participate in the production of human expression through autocorrect, predictive text, and generative AI, I wonder how much of our own labor of translation we are beginning to delegate to the machine.

*To Whom It May Concern* is a speculative operating system that explores this question. Situated within a familiar desktop environment informed by my own professional, academic, and personal life, the project introduces a series of applications that translate human expression according to different social and institutional expectations. An enthusiastic message on a dating app might become an expression of indifference. A mundane description of work becomes a résumé accomplishment. An admission of uncertainty becomes a declaration of professional ambition. In each instance, the language remains English, but the system of value through which it is interpreted changes.

Through familiar computational gestures such as typing, copying, pasting, sending, and revising, I want the participant to encounter translation without necessarily having to seek it out. Rather than asking the computer to translate something, the participant asks it to perform an otherwise ordinary computational task. Translation becomes a condition under which that task can be performed. What happens when copying and pasting no longer guarantees the preservation of information? What happens when the message we send is not the message we intended to communicate? In attempting to make themselves understood, the participant must begin to interpret and negotiate with the computer. They become both the subject of translation and a translator themselves.

In developing the operating system, I also became interested in what happens to the meaning that doesn't survive a translation. I returned to the metaphor of the trash can as a way of giving that meaning a place within the computational environment. If something is discarded in the process of making an expression intelligible to someone else, under what conditions might it be recovered? And who determines whether its loss was necessary in the first place?

I'm not interested in suggesting that there is an authentic version of ourselves that becomes corrupted through computational mediation. We already translate ourselves in relation to the people, cultures, and institutions we navigate. Rather, I'm interested in making that process visible by externalizing some of the decisions we ordinarily make ourselves. Whose understanding of social convention informs these translations? What becomes legible, to whom, and at what expense? I'm also interested in the extent to which we accept the computer's understanding of what constitutes a translation. At what point might something the computer understands as translation be understood by the participant as substitution or censorship?

Ultimately, I want to investigate whether delegating the labor of translation to a machine actually alleviates that labor or simply produces another form of it. If we learn to communicate more effectively by adapting to the computational systems that mediate our expression, are we reclaiming our agency or accommodating the values of the machine? And what does it mean to refuse translation when our ability to participate is contingent upon it? It is this tension that I hope to explore through the interaction itself.

## Research & Process

I've documented much of my research and experimentation throughout the semester in my [weekly verb studies](https://www.figma.com/design/izKWnUAN2Ru8Jrkrp2Wdsg/Surat-Changmanee-VIS-2489-Weekly-Verb-Studies?node-id=0-1).

## Running locally

Requires Node.js 26 or later and a Gemini API key.

```bash
cp .env.example .env        # then set GEMINI_API_KEY in .env
npx --yes bun@1.4.5 install --frozen-lockfile
npm run build
npm run serve               # http://localhost:3000
```

`npm test` runs the deterministic tests; they make no network requests.

## Privacy

Text you type or paste into the workstation is sent to Google's Gemini API to produce its translations, and is subject to Google's terms for that service. Do not enter personal, confidential, or sensitive information. This application does not store that text: the session exists only in your browser tab and is cleared when you log out. To enforce usage limits, the server keeps temporary, in-memory request counts per network address; the hosting provider may keep standard access logs. Fonts are loaded from Google Fonts.

All contacts, correspondence, profiles, and documents are fictional, and nothing is sent to any real recipient. Figures for energy, emotional labor, and other resources expended are speculative accounting, not measurements.

---

You may notice occasional visual disturbances while interacting with the operating system. These are intentional. I was interested in extending the labor of translation beyond language and into the computational environment itself.
