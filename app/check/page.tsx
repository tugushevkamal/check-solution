import PhotoUpload from "@/components/PhotoUpload";

// Страница проверки (адрес /check): загрузка фото и экран результата.
// Заголовок рисует сам компонент — он меняется в зависимости от шага.
export default function CheckPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
      <PhotoUpload />
    </main>
  );
}
