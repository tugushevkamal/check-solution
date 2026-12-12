import type { Metadata } from "next";
import { Handjet, JetBrains_Mono } from "next/font/google";
import MathBackground from "@/components/MathBackground";
import "./globals.css";

// Два шрифта с русскими буквами: точечный для заголовков, «машинописный» для текста.
const handjet = Handjet({
  variable: "--font-handjet",
  subsets: ["latin", "cyrillic"],
});
const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Проверь решение",
  description:
    "Сфоткай решённую задачу: ИИ проверит каждый шаг и покажет, где ошибка, не выдавая сразу ответ.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${handjet.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-surface text-ink">
        <MathBackground />
        {children}
      </body>
    </html>
  );
}
