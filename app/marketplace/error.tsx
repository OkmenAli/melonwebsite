"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="container-page py-20">
      <h1 className="text-2xl font-semibold">
        We could not load the marketplace.
      </h1>
      <p className="my-5">Check your filters or try again in a moment.</p>
      <button onClick={reset} className="underline">
        Try again
      </button>
      <a className="ml-6 underline" href="/marketplace">
        Clear filters
      </a>
    </main>
  );
}
