"use client";

import { useState } from "react";

type Option = { id: string; key: string; text: string; is_correct?: boolean | null };
type Question = { id: string; question_text: string; options: Option[] };

export function PastQuizQuestions({ questions }: { questions: Question[] }) {
  const [selected, setSelected] = useState<Record<string, string>>({});

  return <section className="mt-6 grid gap-3">
    <h2 className="text-xl font-semibold">Quiz questions</h2>
    {questions.length ? questions.map((question, index) => {
      const selectedId = selected[question.id];
      const chosenOption = question.options.find((option) => option.id === selectedId);
      return <article key={question.id} className="rounded-xl border border-[#e5ebe4] bg-white p-5">
        <h3 className="font-semibold">Question {index + 1}: {question.question_text}</h3>
        <ul className="mt-4 grid gap-2">
          {question.options.map((option) => {
            const isSelected = selectedId === option.id;
            const isCorrect = option.is_correct === true;
            const reveal = Boolean(selectedId);
            const style = reveal && isCorrect
              ? "border-[#a9c6ab] bg-[#edf5ed] text-[#355d49]"
              : isSelected && !isCorrect
                ? "border-[#e5aaa1] bg-[#fff1ef] text-[#9d4035]"
                : "border-[#edf0eb] hover:bg-[#f8faf7]";
            return <li key={option.id}>
              <button type="button" onClick={() => setSelected((current) => ({ ...current, [question.id]: option.id }))} className={`w-full rounded-lg border p-3 text-left text-sm ${style}`}>
                <b>{option.key}.</b> {option.text}
                {reveal && isCorrect && <span className="ml-2 text-xs font-semibold">Correct answer</span>}
                {isSelected && !isCorrect && <span className="ml-2 text-xs font-semibold">Wrong answer</span>}
              </button>
            </li>;
          })}
        </ul>
        {chosenOption && chosenOption.is_correct !== true && <p className="mt-3 text-sm font-semibold text-[#9d4035]">Wrong answer — the correct option is highlighted above.</p>}
      </article>;
    }) : <p className="rounded-xl border border-[#e5ebe4] bg-white p-5 text-sm text-[#737f76]">Questions are unavailable right now. Please refresh and try again.</p>}
  </section>;
}
