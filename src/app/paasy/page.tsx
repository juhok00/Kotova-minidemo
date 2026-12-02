import { AccessForm } from '@/features/access';

export default function AccessPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-16">
      <h1 className="text-2xl font-semibold">Demon pääsykoodi</h1>
      <p className="text-slate-700">
        Tämä on siivousyrityksen muutospyyntöjen demo. Kirjoita saamasi pääsykoodi jatkaaksesi.
      </p>
      <AccessForm />
    </main>
  );
}
