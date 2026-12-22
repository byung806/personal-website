/** One benchmark case, laid out as what Minion sees, what it should do, and what fails it. */
export function TestCase({ rows, caption }: { rows: { label: string; text: string }[]; caption: string }) {
  return (
    <figure className="my-14 md:my-16">
      <dl className="divide-y divide-gray-200 rounded-2xl border border-gray-200 px-5 dark:divide-gray-800 dark:border-gray-800 sm:px-7">
        {rows.map(({ label, text }) => (
          <div key={label} className="grid gap-1 py-5 sm:grid-cols-[120px_1fr] sm:gap-6">
            <dt className="text-base font-semibold text-[rgb(18,18,19)] dark:text-gray-200">{label}</dt>
            <dd className="text-base leading-7 text-[rgb(90,96,112)] dark:text-gray-400">{text}</dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-5 text-sm leading-relaxed text-[rgb(90,96,112)] dark:text-gray-400">{caption}</figcaption>
    </figure>
  );
}
