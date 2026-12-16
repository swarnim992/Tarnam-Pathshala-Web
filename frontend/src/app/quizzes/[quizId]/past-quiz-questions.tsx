"use client";

import { useState } from "react";

type Option = { id: string; key: string; text: string; is_correct?: boolean | null };
type Question = { id: string; question_text: string; explanation?: string | null; options: Option[] };

export function PastQuizQuestions({ questions }: { questions: Question[] }) {
  const [selected, setSelected] = useState<Record<string, string>>({});

  return <section className="mt-8">
    <div className="mb-2 flex items-end justify-between"><h2 className="text-xl font-semibold">Quiz questions</h2><span className="text-xs text-[#777d85]">Try an answer</span></div>
    {questions.length ? questions.map((question, index) => {
      const selectedId = selected[question.id];
      const chosenOption = question.options.find((option) => option.id === selectedId);
      return <article key={question.id} className="border-b border-[#dcd8ed] py-5">
        <h3 className="font-semibold leading-6"><span className="mr-2 text-xs font-bold text-[#5262b8]">{String(index + 1).padStart(2, "0")}</span>{question.question_text}</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {question.options.map((option) => {
            const isSelected = selectedId === option.id;
            const isCorrect = option.is_correct === true;
            const reveal = Boolean(selectedId);
            const style = reveal && isCorrect
              ? "border-[#9bc479] bg-[#edf5d8] text-[#385021]"
              : isSelected && !isCorrect
                ? "border-[#f1a394] bg-[#ffebe4] text-[#8f392c]"
                : "border-[#dedbea] bg-white/65 hover:border-[#8b88cf] hover:bg-white";
            return <li key={option.id}>
              <button type="button" onClick={() => setSelected((current) => ({ ...current, [question.id]: option.id }))} className={`w-full rounded-xl border p-3 text-left text-sm transition ${style}`}>
                <b>{option.key}.</b> {option.text}
                {reveal && isCorrect && <span className="ml-2 text-xs font-semibold">Correct answer</span>}
                {isSelected && !isCorrect && <span className="ml-2 text-xs font-semibold">Wrong answer</span>}
              </button>
            </li>;
          })}
        </ul>
        {chosenOption && question.explanation && <p className="mt-3 rounded-lg bg-white/70 p-3 text-xs leading-relaxed text-[#4a5568]"><strong>Explanation:</strong> {question.explanation}</p>}
        {chosenOption && chosenOption.is_correct !== true && <p className="mt-3 text-xs font-semibold text-[#c25545]">Not quite — the correct option is highlighted above.</p>}
      </article>;
    }) : <p className="border-y border-[#dcd8ed] py-5 text-sm text-[#687180]">Questions are unavailable right now. Please refresh and try again.</p>}
  </section>;
}
