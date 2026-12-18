import type { Lang } from "./config";

type Pair = { hi: string; en: string };
export type HelpSection = { title: Pair; steps: Pair[] };

// Short, numbered steps. Hindi is primary; one short English line follows each.
export const participantHelp: { title: Pair; sections: HelpSection[] } = {
  title: { hi: "सहायता: प्रश्नोत्तरी कैसे दें", en: "Help: how to take a quiz" },
  sections: [
    { title: { hi: "कैसे जुड़ें", en: "How to join" }, steps: [
      { hi: "मुख पृष्ठ पर आज की प्रश्नोत्तरी चुनें, या अध्यापक का भेजा लिंक खोलें।", en: "Pick today's quiz on the home page, or open the link your teacher sent." },
      { hi: "अपना नाम और मोबाइल नंबर लिखें। खाता या OTP नहीं चाहिए।", en: "Enter your name and mobile number. No account or OTP." },
      { hi: "\"प्रारंभ करें\" दबाएँ।", en: "Press Start." },
    ] },
    { title: { hi: "प्रश्नोत्तरी देना", en: "Taking the quiz" }, steps: [
      { hi: "एक स्क्रीन पर एक प्रश्न आता है। उत्तर छूकर चुनें, फिर \"आगे\" दबाएँ।", en: "One question per screen. Tap an answer, then press Next." },
      { hi: "समय वाली प्रश्नोत्तरी में ऊपर बचा समय दिखता है।", en: "If the quiz is timed, the time left shows at the top." },
      { hi: "अंत में \"जमा करें\" दबाएँ। जमा करने के बाद उत्तर बदले नहीं जा सकते।", en: "Press Submit at the end. Answers cannot be changed after that." },
    ] },
    { title: { hi: "उत्तर कब दिखेंगे", en: "When answers appear" }, steps: [
      { hi: "सही उत्तर और स्पष्टीकरण प्रश्नोत्तरी बंद होने के बाद दिखते हैं।", en: "Correct answers and explanations appear after the quiz closes." },
      { hi: "तब मुख पृष्ठ पर \"पिछली\" सूची में उसे खोलें।", en: "Then open it from the Past list on the home page." },
    ] },
    { title: { hi: "इस फ़ोन पर कोई और है?", en: "Someone else on this phone?" }, steps: [
      { hi: "प्रश्नोत्तरी के पन्ने पर \"कोई और?\" दबाएँ।", en: "On the quiz page, press \"Someone else?\"." },
      { hi: "नया नाम और मोबाइल नंबर लिखें। हर व्यक्ति का अपना परिणाम बनता है।", en: "Enter the new name and mobile number. Everyone gets their own result." },
    ] },
    { title: { hi: "फ़ोन पर ऐप की तरह रखें", en: "Keep it on your phone" }, steps: [
      { hi: "ब्राउज़र के मेनू में \"होम स्क्रीन पर जोड़ें\" चुनें।", en: "In the browser menu choose Add to Home screen." },
      { hi: "ऊपर \"अक्षर बड़े करें\" से बड़े अक्षर कर सकते हैं।", en: "Use the text-size button at the top for bigger letters." },
    ] },
  ],
};

export const teacherHelp: { title: Pair; sections: HelpSection[] } = {
  title: { hi: "सहायता: अध्यापकों के लिए", en: "Help: for teachers" },
  sections: [
    { title: { hi: "3 चरणों में प्रश्नोत्तरी बनाएँ", en: "Create a quiz in 3 steps" }, steps: [
      { hi: "\"नई प्रश्नोत्तरी\" दबाएँ, शीर्षक और कक्षा चुनें, और पाठ लिखें या फोटो लगाएँ।", en: "Press New quiz, choose a title and class, then type the text or add a photo." },
      { hi: "प्रश्न जाँचें: सही उत्तर, शब्द और स्पष्टीकरण ठीक करें।", en: "Review the questions: fix the correct answer, wording and explanation." },
      { hi: "समय चुनकर प्रकाशित करें और लिंक साझा करें।", en: "Pick the timing, publish, and share the link." },
    ] },
    { title: { hi: "पुस्तक के पन्ने की फोटो", en: "Photo of a book page" }, steps: [
      { hi: "पन्ना सीधा रखें, पूरी रोशनी में, साफ़ फोटो लें।", en: "Hold the page flat, in good light, and take a clear photo." },
      { hi: "फोटो से निकला पाठ पढ़ें और गलत शब्द सुधारें, फिर प्रश्न बनवाएँ।", en: "Read the extracted text, fix wrong words, then generate questions." },
    ] },
    { title: { hi: "AI के प्रश्न ध्यान से जाँचें", en: "Review AI questions carefully" }, steps: [
      { hi: "AI से गलती हो सकती है। हर प्रश्न का सही उत्तर अपनी पुस्तक से मिलाएँ।", en: "AI can make mistakes. Check every correct answer against your book." },
      { hi: "जो प्रश्न ठीक न हो उसे संपादित करें या हटा दें। गलत उत्तर हों तो प्रकाशित न करें।", en: "Edit or delete any weak question. Do not publish wrong answers." },
    ] },
    { title: { hi: "समय के विकल्प", en: "Timing options" }, steps: [
      { hi: "अभी शुरू करें, या आगे की तारीख और समय चुनें।", en: "Start now, or choose a later date and time." },
      { hi: "बंद होने का समय चुनें, या अध्यापक के बंद करने तक खुला रखें।", en: "Pick a closing time, or keep it open until you end it." },
      { hi: "कुल अवधि (मिनट) रखने पर हर व्यक्ति को उतना ही समय मिलता है।", en: "With a duration in minutes, each person gets the same time to answer." },
      { hi: "अभी तय नहीं? \"सहेजें, बाद में प्रकाशित करें\" दबाएँ। प्रश्नोत्तरी ड्राफ़्ट में रहेगी।", en: "Not sure yet? Press Save, publish later. The quiz waits in Drafts." },
      { hi: "प्रकाशित होने के बाद भी \"समय बदलें\" से समय बदल सकते हैं, जब तक प्रश्नोत्तरी बंद न हो।", en: "After publishing, use Change time until the quiz closes." },
    ] },
    { title: { hi: "WhatsApp पर साझा करना", en: "Sharing on WhatsApp" }, steps: [
      { hi: "प्रश्नोत्तरी पर \"साझा करें\" दबाएँ।", en: "Press Share on the quiz." },
      { hi: "\"WhatsApp\" बटन से समूह में लिंक भेजें, या \"लिंक कॉपी\" से कहीं भी चिपकाएँ।", en: "Use the WhatsApp button to send to a group, or copy the link and paste it anywhere." },
    ] },
    { title: { hi: "प्रश्नोत्तरी फिर से जारी करें", en: "Release a quiz again" }, steps: [
      { hi: "उस प्रश्नोत्तरी पर \"फिर से जारी करें (नया संस्करण)\" दबाएँ।", en: "Press Release again (new version) on that quiz." },
      { hi: "नई ड्राफ़्ट बनती है, नए लिंक के साथ। प्रश्न सुधारें, नया समय चुनें और प्रकाशित करें।", en: "A new draft is made with a new link. Edit questions, set new timing, and publish." },
      { hi: "पुरानी प्रश्नोत्तरी के परिणाम वैसे ही रहते हैं। मासिक सूची में हर व्यक्ति का सबसे अच्छा अंक ही गिना जाता है।", en: "The old quiz keeps its results. The monthly list counts each person's best score only once." },
    ] },
  ],
};

export function pick(p: Pair, lang: Lang) { return p[lang]; }
