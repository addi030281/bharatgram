
export default function Home() {
  return (
    <main className="min-h-screen text-slate-900">
      {/* Navigation */}
      <nav className="flex flex-col gap-4 bg-transparent px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5 md:px-16">
        <h1 className="text-center text-2xl font-black sm:text-left">
          <span className="text-orange-500">Bharat</span>
          <span className="text-green-600">Gram</span>
        </h1>

        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
          <a
            href="/login"
            className="flex min-h-12 items-center justify-center rounded-full border border-white/80 bg-white/75 px-5 py-3 text-base font-bold text-slate-800 shadow-sm backdrop-blur-sm transition hover:bg-white"
          >
            Log in
          </a>

          <a
            href="/signup"
            className="flex min-h-12 items-center justify-center rounded-full bg-orange-500 px-5 py-3 text-base font-bold text-white shadow-md transition hover:bg-orange-600"
          >
            Join Now
          </a>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="px-6 py-24 text-center md:py-36">
        <div className="mx-auto max-w-4xl">
          <span className="rounded-full border border-orange-200 bg-white/80 px-5 py-2 text-sm font-semibold text-orange-600">
            🇮🇳 Made for India. Connected to the World.
          </span>

          <h2 className="mt-8 text-5xl font-black leading-tight md:text-7xl">
            Your Voice.
            <br />
            Your Community.
            <br />
            <span className="bg-gradient-to-r from-orange-500 via-red-500 to-green-600 bg-clip-text text-transparent">
              Your BharatGram.
            </span>
          </h2>

          <p className="mx-auto mt-8 max-w-2xl text-lg leading-8 text-slate-600">
            Create, share and connect with people across India.
            Discover communities, express yourself and unlock
            opportunities as a creator.
          </p>

          <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
            <a
              href="/signup"
              className="rounded-full bg-orange-500 px-9 py-4 text-lg font-bold text-white shadow-lg hover:bg-orange-600"
            >
              Get Started →
            </a>

            <a
              href="/feed"
              className="rounded-full border-2 border-slate-300 bg-white/80 px-9 py-4 text-lg font-bold hover:bg-white"
            >
              Explore BharatGram
            </a>
          </div>

          <p className="mt-8 text-sm font-semibold tracking-wider text-slate-500">
            CREATE • SHARE • CONNECT • EARN
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="px-6 py-20 md:px-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-3xl font-black md:text-4xl">
            Everything You Love, All in One Place
          </h2>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 md:grid-cols-4">
            {[
              {
                icon: "📸",
                title: "Create",
                description: "Share your photos, videos and creativity.",
              },
              {
                icon: "🌍",
                title: "Connect",
                description: "Discover people and communities across India.",
              },
              {
                icon: "❤️",
                title: "Engage",
                description: "Like, comment, share and repost content.",
              },
              {
                icon: "💰",
                title: "Earn",
                description: "Explore opportunities to grow as a creator.",
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="rounded-3xl border border-white/70 bg-white/75 p-7 shadow-sm backdrop-blur-sm transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="text-4xl">{feature.icon}</div>
                <h3 className="mt-5 text-xl font-bold">
                  {feature.title}
                </h3>
                <p className="mt-3 leading-7 text-slate-600">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Brand Message */}
      <section className="border-y border-white/50 bg-white/55 px-6 py-16 text-center backdrop-blur-sm">
        <h2 className="text-3xl font-black md:text-4xl">
          India Deserves Its Own Social Platform.
        </h2>

        <p className="mx-auto mt-5 max-w-2xl leading-7 text-slate-600">
          A place where every voice matters, every culture belongs
          and every creator gets an opportunity to grow.
        </p>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/50 bg-white/65 px-6 py-8 text-center text-sm text-slate-600 backdrop-blur-md">
        © 2026 BharatGram. Create • Share • Connect • Earn.
      </footer>
    </main>
  );
}
