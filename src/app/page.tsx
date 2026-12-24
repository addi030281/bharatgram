
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f8fafc] text-slate-900">
      <nav className="flex items-center justify-between border-b bg-white px-6 py-5 md:px-16">
        <h1 className="text-2xl font-black tracking-tight">
          <span className="text-orange-500">Bharat</span>
          <span className="text-green-600">Gram</span>
        </h1>

        <div className="hidden gap-8 font-medium md:flex">
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#features">Features</a>
        </div>

        <div className="flex gap-3">
          <button className="rounded-full border border-slate-300 px-5 py-2 font-semibold">
            Log in
          </button>
          <button className="rounded-full bg-orange-500 px-5 py-2 font-semibold text-white hover:bg-orange-600">
            Join Now
          </button>
        </div>
      </nav>

      <section
        id="home"
        className="relative overflow-hidden px-6 py-24 text-center md:px-16 md:py-36"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-orange-100 via-white to-green-100 opacity-80" />

        <div className="relative mx-auto max-w-4xl">
          <span className="mb-6 inline-block rounded-full border border-orange-200 bg-white px-5 py-2 text-sm font-semibold text-orange-600">
            🇮🇳 Made for India. Connected to the World.
          </span>

          <h2 className="text-5xl font-black leading-tight md:text-7xl">
            Your Voice.
            <br />
            Your Community.
            <br />
            <span className="bg-gradient-to-r from-orange-500 via-red-500 to-green-600 bg-clip-text text-transparent">
              Your BharatGram.
            </span>
          </h2>

          <p className="mx-auto mt-8 max-w-2xl text-lg leading-8 text-slate-600 md:text-xl">
            Create, share and connect with people across India.
            Discover communities, express yourself and unlock
            opportunities as a creator.
          </p>

          <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
            <button className="rounded-full bg-orange-500 px-9 py-4 text-lg font-bold text-white shadow-lg shadow-orange-200 transition hover:-translate-y-1 hover:bg-orange-600">
              Get Started →
            </button>
            <button className="rounded-full border-2 border-slate-300 bg-white px-9 py-4 text-lg font-bold transition hover:border-green-500">
              Explore BharatGram
            </button>
          </div>

          <p className="mt-8 text-sm font-medium text-slate-500">
            CREATE • SHARE • CONNECT • EARN
          </p>
        </div>
      </section>

      <section id="features" className="px-6 py-20 md:px-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-3xl font-black md:text-4xl">
            Everything You Love, All in One Place
          </h2>

          <div className="mt-12 grid gap-6 md:grid-cols-4">
            {[
              ["📸", "Create", "Share your moments and creativity."],
              ["🌍", "Connect", "Find people and communities."],
              ["❤️", "Engage", "Like, comment and discover content."],
              ["💰", "Earn", "Explore opportunities for creators."],
            ].map(([icon, title, description]) => (
              <div
                key={title}
                className="rounded-3xl border border-slate-100 bg-white p-7 shadow-sm transition hover:-translate-y-2 hover:shadow-xl"
              >
                <div className="text-4xl">{icon}</div>
                <h3 className="mt-5 text-xl font-bold">{title}</h3>
                <p className="mt-3 leading-7 text-slate-600">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="bg-slate-900 px-6 py-16 text-center text-white">
        <h2 className="text-3xl font-black md:text-4xl">
          India Deserves Its Own Social Platform.
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-slate-300">
          A place where every voice matters, every culture belongs
          and every creator gets an opportunity to grow.
        </p>
      </section>

      <footer className="bg-white px-6 py-8 text-center text-sm text-slate-500">
        © 2026 BharatGram. Create • Share • Connect • Earn.
      </footer>
    </main>
  );
}
