'use client';

import { useActionState } from 'react';
import { gradePracticeAction } from '@/lib/actions/bank';

/** تدريب على أسئلة الحصة: تسليم → نتيجة فورية + التفسير، وزرار «جرب تاني». */
export default function Practice({ lessonId, questions, courseId }) {
  const [state, action, pending] = useActionState(gradePracticeAction, null);
  const graded = state?.done ? new Map(state.results.map((r) => [r.id, r])) : null;

  if (graded) {
    return (
      <div className="en-practice">
        <div className="en-practice-score">
          <b>{state.percent}%</b>
          <span>{state.right} من {state.total} صح</span>
        </div>
        <ul className="en-tlist">
          {state.questions.map((q) => {
            const r = graded.get(q.id);
            return (
              <li className="en-trow en-practice-row" key={q.id}>
                <div style={{ flex: 1 }}>
                  <b>{q.text}</b>
                  <p className={r?.correct ? 'ok' : 'bad'}>
                    {r?.picked === null ? 'ماحلتهاش' : `إجابتك: ${q.options[r.picked]}`}
                    {r?.correct ? ' — صح' : ` — الصح: ${q.options[r.correctIndex]}`}
                  </p>
                  {r?.explanation ? <p className="small muted">ليه؟ {r.explanation}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="en-actions" style={{ marginTop: 20 }}>
          <a className="btn btn-primary" href={`/courses/${courseId}/lessons/${lessonId}/practice?skip=${state.results.map((r) => r.id).join(',')}`}>
            جرب تاني بأسئلة تانية
          </a>
          <a className="btn btn-ghost" href={`/courses/${courseId}/lessons/${lessonId}`}>رجوع للحصة</a>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="en-practice">
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="questionIds" value={questions.map((q) => q.id).join(',')} />
      {state?.error ? <div className="alert alert-error">{state.error}</div> : null}
      <ol className="en-tlist">
        {questions.map((q, index) => (
          <li className="en-trow en-practice-row" key={q.id}>
            <div style={{ flex: 1 }}>
              <b>{index + 1}. {q.text}</b>
              <div className="en-practice-opts">
                {q.options.map((option, i) => (
                  <label className="en-pick" key={i}>
                    <input type="radio" name={`q_${q.id}`} value={i} />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <button className="btn btn-primary" type="submit" disabled={pending} style={{ marginTop: 18 }}>
        {pending ? 'بيتصحح…' : 'سلّم وشوف النتيجة'}
      </button>
    </form>
  );
}
