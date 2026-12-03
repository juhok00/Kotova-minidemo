import { LoginForm } from '@/features/auth';
import { GuideLinks } from '@/features/guide';
import { Banner } from '@/shared/ui';

export default async function LoginPage({ searchParams }: PageProps<'/kirjaudu'>) {
  const { virhe } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Kirjaudu sisään</h1>
        <p className="mt-2 text-slate-700">
          Siivouksen muutospyyntöjen demo. Valitse demotunnus tai kirjoita tunnukset itse.
        </p>
      </div>
      {virhe === 'rooli' && (
        <Banner tone="error">Käyttäjätunnuksella ei ole roolia tässä demossa.</Banner>
      )}
      <LoginForm />
      <div className="flex flex-wrap gap-2">
        <GuideLinks appearance="header" />
      </div>
    </main>
  );
}
