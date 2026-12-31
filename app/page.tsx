import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-ink text-white">
      <div className="flex flex-1 flex-col justify-center gap-8 px-6 py-16 sm:px-16">
        <Image src="/lockup.png" alt="CrimeBook" width={200} height={199} className="brightness-0 invert" priority />
        <h1 className="max-w-xl font-bold tracking-tight text-4xl leading-tight sm:text-5xl">
          Report crime and follow what happens next
        </h1>
        <p className="max-w-xl text-lg">CrimeBook is a phone app. This site is for its administrators.</p>
      </div>
      <Link
        href="/admin"
        className="flex min-h-20 items-center justify-between bg-brand px-6 text-lg font-bold hover:bg-teal sm:px-16"
      >
        Sign in as an administrator
        <span aria-hidden="true">→</span>
      </Link>
    </main>
  );
}
