import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Шрифт Inter с поддержкой кириллицы (русских букв).
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Проверь решение",
  description:
    "Сфоткай решённую задачу: ИИ проверит каждый шаг и покажет, где ошибка, не выдавая сразу ответ.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
