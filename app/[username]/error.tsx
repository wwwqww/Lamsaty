"use client";

export default function PublicProfileError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">تعذر تحميل البطاقة</h1>
      <p>الخدمة غير متاحة مؤقتًا. حاول مرة أخرى بعد قليل.</p>
      <button
        className="rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white"
        onClick={reset}
      >
        إعادة المحاولة
      </button>
    </main>
  );
}
