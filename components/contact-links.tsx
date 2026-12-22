'use client';

import { useState } from 'react';

const link = 'py-1 underline decoration-black/20 decoration-1 underline-offset-4 transition-colors hover:text-black hover:decoration-black';

/** Resume, LinkedIn, and email (which copies the address). */
export default function ContactLinks({ className = '' }: { className?: string }) {
  const [copied, setCopied] = useState(false);

  const copyEmail = async () => {
    await navigator.clipboard.writeText('byung806@gmail.com');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex gap-5 font-sans text-[15px] text-[#4d4b55] ${className}`}>
      <a href="/Bryan_Yung_Resume.pdf" target="_blank" rel="noopener noreferrer" className={link}>Resume</a>
      <a href="https://www.linkedin.com/in/bryan-yung-9724952b9/" target="_blank" rel="noopener noreferrer" className={link}>LinkedIn</a>
      <button onClick={copyEmail} aria-label="Copy email address" className={link}>
        <span aria-live="polite">{copied ? 'Copied' : 'Email'}</span>
      </button>
    </div>
  );
}
