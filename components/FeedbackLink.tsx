import { FEEDBACK_FORM_URL } from "@/lib/config";

// Кнопка «Оставить отзыв»: открывает Google Form в новой вкладке.
export default function FeedbackLink() {
  if (!FEEDBACK_FORM_URL) return null;
  return (
    <a
      href={FEEDBACK_FORM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="self-center rounded-xl border-2 border-slate-300 bg-white px-5 py-2 font-semibold text-slate-700 hover:bg-slate-100"
    >
      💬 Оставить отзыв
    </a>
  );
}
