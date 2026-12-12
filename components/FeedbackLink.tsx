import { FEEDBACK_FORM_URL } from "@/lib/config";

// Кнопка «Оставить отзыв»: открывает Google Form в новой вкладке.
export default function FeedbackLink() {
  if (!FEEDBACK_FORM_URL) return null;
  return (
    <a
      href={FEEDBACK_FORM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="btn self-center"
    >
      Оставить отзыв
    </a>
  );
}
