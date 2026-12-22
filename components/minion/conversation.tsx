export type Message = { from: 'me' | 'minion'; text: string } | { time: string };

/** An illustrated text thread. The messages are invented, so always caption it as such. */
export function Conversation({ messages, caption }: { messages: Message[]; caption: string }) {
  return (
    <figure className="my-14 md:my-16">
      <div className="rounded-2xl bg-[#f6f6f7] dark:bg-[#141414] px-4 py-10 sm:py-14">
        <ol className="mx-auto flex max-w-[400px] flex-col text-[16px] leading-[1.35]">
          {messages.map((message, i) => {
            if ('time' in message) {
              return (
                <li key={i} className="pb-3 pt-7 text-center text-xs text-gray-500 first:pt-0 dark:text-gray-400">
                  {message.time}
                </li>
              );
            }
            const mine = message.from === 'me';
            const previous = messages[i - 1];
            const grouped = previous && 'from' in previous && previous.from === message.from;
            return (
              <li
                key={i}
                className={`w-fit max-w-[82%] rounded-[20px] px-4 py-2.5 ${i > 0 ? (grouped ? 'mt-1' : 'mt-3') : ''} ${
                  mine
                    ? 'self-end bg-[#0071e3] text-white'
                    : 'self-start bg-[#e5e5ea] text-[#1c1c1e] dark:bg-[#2c2c2e] dark:text-gray-100'
                }`}
              >
                <span className="sr-only">{mine ? 'Bryan: ' : 'Minion: '}</span>
                {message.text}
              </li>
            );
          })}
        </ol>
      </div>
      <figcaption className="mt-5 text-sm leading-relaxed text-[rgb(90,96,112)] dark:text-gray-400">{caption}</figcaption>
    </figure>
  );
}
