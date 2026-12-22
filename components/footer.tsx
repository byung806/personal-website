import ContactLinks from '@/components/contact-links';
import Webring from '@/components/webring';

export default function Footer() {
  return (
    <footer className="w-full px-6 pb-12 pt-8 md:px-10 lg:px-16">
      <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-4 sm:flex-row">
        <ContactLinks />
        <Webring />
      </div>
    </footer>
  );
}
