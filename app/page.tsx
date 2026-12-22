import Drops from '@/components/drops/drops';

export default function HomePage() {
  return (
    <main id="home" className="drops-page">
      <Drops />
      <div className="absolute left-6 top-5 z-10 pointer-events-none md:left-10 md:top-7 lg:left-16">
        <h1 className="font-sans text-[26px] font-[550] leading-tight tracking-tight text-[#17161a]">Bryan Yung</h1>
        <p className="font-sans text-[15px] text-[#4d4b55]">Computer Science at Carnegie Mellon</p>
      </div>
      <p className="absolute inset-x-6 bottom-14 z-[25] text-center text-[13px] leading-snug text-[#4d4b55] md:inset-x-auto md:right-10 md:text-right lg:right-16">
        All the oil paintings are procedural, no AI images.
        <br />
        Open a project to repaint its landscape.
      </p>
    </main>
  );
}
