import type { Metadata } from "next";
import { ClosingCta, Eyebrow, PageHead } from "@/components/Bits";
import { POTHOLE_APP as A } from "@/lib/content";

export const metadata: Metadata = {
  title: "Pothole Detector",
  description:
    "The installable field app from Qualiteknik's road-monitoring work: 50 Hz accelerometer and GPS logging, bump detection and event photos, all kept on the phone.",
};

/**
 * Landing page for the pothole-detector PWA, which itself lives at /pothole
 * as a static Vite build. Plain <a> rather than <Link> for anything pointing
 * there: it is not a Next route, and client-side navigation would 404.
 */
export default function PotholeDetectorPage() {
  return (
    <main className="flex-1">
      <PageHead eyebrow={A.eyebrow} title={A.title} lede={A.lede} />

      <section className="border-b border-rule">
        <div className="mx-auto grid max-w-6xl gap-14 px-6 py-16 sm:py-20 lg:grid-cols-[1fr_22rem]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-5">
              <a
                href={A.appHref}
                className="inline-block border border-ink bg-ink px-6 py-3 text-sm font-medium tracking-wide text-paper transition-colors duration-300 hover:border-signal hover:bg-signal"
              >
                {A.openLabel}
              </a>
              <span className="readout rounded-full border border-signal/40 px-3 py-1.5 text-signal">
                PWA · Live
              </span>
            </div>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-faint">{A.installNote}</p>

            <dl className="mt-12 grid gap-px border border-rule bg-rule sm:grid-cols-2">
              {A.does.map((d) => (
                <div key={d.label} className="bg-paper p-5">
                  <dt className="readout text-signal">{d.label}</dt>
                  <dd className="mt-2.5 text-sm leading-relaxed text-ink-soft">{d.note}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-10 max-w-2xl border-l-2 border-signal py-1 pl-5 text-sm leading-relaxed text-ink-soft">
              {A.honesty}
            </p>

            <div className="mt-14">
              <Eyebrow>Install</Eyebrow>
              <ul className="mt-6">
                {A.install.map((i) => (
                  <li
                    key={i.platform}
                    className="grid gap-2 border-t border-rule py-5 sm:grid-cols-[11rem_1fr]"
                  >
                    <span className="readout text-ink-faint">{i.platform}</span>
                    <span className="text-sm leading-relaxed text-ink-soft">{i.steps}</span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-rule pt-5 text-xs leading-relaxed text-ink-faint">
                {A.permissions}
              </p>
            </div>
          </div>

          {/* Live preview. Same origin, so the frame can be granted the
              sensors; on a phone the full app is one tap away instead. */}
          <div className="hidden lg:block">
            <div className="sticky top-24">
              <p className="readout mb-3 text-ink-faint">Live preview</p>
              <div className="overflow-hidden rounded-[2.2rem] border-[10px] border-ink bg-ink shadow-xl">
                <iframe
                  src={A.appHref}
                  title="Pothole detector app preview"
                  className="block h-[640px] w-full bg-[#1e293b]"
                  allow="accelerometer; gyroscope; magnetometer; geolocation; camera"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <ClosingCta
        eyebrow="Behind the App"
        title="See how the models were evaluated."
        note="Capture is the easy half. The case study shows the classifiers, the confusion matrix, and where every model struggles."
        primary={{ href: "/work", label: "Read the Case Study" }}
        secondary={{ href: "/contact", label: "Start a Project" }}
      />
    </main>
  );
}
