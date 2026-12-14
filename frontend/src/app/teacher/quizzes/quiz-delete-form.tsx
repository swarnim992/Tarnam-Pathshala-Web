"use client";

import { deleteQuiz } from "@/app/actions";

export function QuizDeleteForm({ quizId, title }: { quizId: string; title: string }) {
  return (
    <form
      action={deleteQuiz}
      onSubmit={(event) => {
        if (!window.confirm(`Delete ${title}? It will be hidden but its history will be retained.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="quiz_id" value={quizId} />
      <button className="danger-button" type="submit">Delete {title}</button>
    </form>
  );
}
