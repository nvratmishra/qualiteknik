import type { Metadata } from "next";
import { Eyebrow, PageHead } from "@/components/Bits";
import { FIRM } from "@/lib/content";

export const metadata: Metadata = {
  title: "Machine Learns Pothole - Privacy Policy",
  description:
    "Privacy policy for Machine Learns Pothole, the Android and web app that records road bumps, GPS and optional photos on the phone. Nothing is sent to Qualiteknik.",
};

/** One clause of the policy: a heading and its paragraphs, at reading width. */
function Clause({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-rule pt-6">
      <h2 className="text-lg leading-snug">{heading}</h2>
      <div className="mt-3 space-y-4 leading-relaxed text-ink-soft">{children}</div>
    </div>
  );
}

const link =
  "text-ink underline decoration-rule underline-offset-4 transition-colors hover:text-signal";

export default function PotholePrivacyPage() {
  return (
    <main className="flex-1">
      <PageHead
        eyebrow="Machine Learns Pothole"
        title="Privacy policy"
        lede="The app records road bumps, positions and, if you switch the camera on, photos of the road. All of it stays on your phone until you choose to export it. Qualiteknik receives none of it."
      />

      <section className="border-b border-rule">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <Eyebrow>Last updated 14 December 2026</Eyebrow>

          <div className="mt-12 grid max-w-3xl gap-10">
            <Clause heading="Who this covers">
              <p>
                This policy covers Machine Learns Pothole for Android and the same app on the web
                at qualiteknik.site/pothole. Both are published by 13097331 Canada Inc., trading
                as Qualiteknik.
              </p>
            </Clause>

            <Clause heading="What the app records">
              <p>While you record a drive, the app saves on your phone:</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>readings from the phone&rsquo;s motion sensor (accelerometer);</li>
                <li>the phone&rsquo;s GPS position, speed, heading and the time of each reading;</li>
                <li>
                  if you switch the camera on, photos of the road ahead at the moment of each
                  detected bump or pothole. The camera picture is analysed on the phone itself.
                </li>
              </ul>
              <p>
                Photos can show people, vehicles and licence plates. Review them before you share
                them with anyone.
              </p>
            </Clause>

            <Clause heading="What Qualiteknik receives">
              <p>
                Nothing, unless your phone is part of a fleet (below). There are no accounts, no
                analytics, no advertising, no crash reporting and no tracking. The Android app also
                opts out of Android&rsquo;s cloud backup, so your drives are not copied into a
                Google backup.
              </p>
            </Clause>

            <Clause heading="When data leaves your phone">
              <p>
                When you export it. Export opens Android&rsquo;s share sheet (or your
                browser&rsquo;s download on the web), and you choose where the file goes: email,
                cloud storage, another app. What happens to it there is up to you and that
                service.
              </p>
              <p>
                When you tap Send to fleet, if you joined a fleet. A fleet is used by an
                organization running a survey with several phones, such as a pilot with a city.
                Joining needs a code from that organization and is done once, on purpose; nothing
                is sent until you tap Send to fleet. Each drive is then sent with its route, the
                bumps and camera sightings in it (place, time, motion readings, labels), their
                photos, and the drive&rsquo;s motion trace. It is stored by Qualiteknik with
                Supabase in Canada (Montr&eacute;al region) and processed on qualiteknik.site
                in Montr&eacute;al, and is seen only by people the organization gives the
                reviewer code to. The phone is known by a random code and the name you give it,
                not by your name or account. Leave the fleet in the app to stop sending; to have
                what was sent removed, write to anuvrat.mishra@qualiteknik.site.
              </p>
            </Clause>

            <Clause heading="Map and road-feature lookups">
              <p>The app uses OpenStreetMap, a free public map, in two ways:</p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  When you open the map, map images are loaded from OpenStreetMap&rsquo;s tile
                  servers. As with any web map, those servers see your internet address and
                  which area you are looking at.
                </li>
                <li>
                  To tell potholes apart from speed humps, rail crossings and intersections, the
                  app asks OpenStreetMap&rsquo;s public Overpass service for the mapped features
                  in an area about 2 km across around your recorded events. It sends the edges
                  of that area, never the events themselves. The request goes to
                  overpass-api.de (run by FOSSGIS e.V., Germany); if that server is busy, it
                  goes to one of its two sister servers, also run by FOSSGIS in Germany.
                </li>
              </ul>
              <p>
                Links to OpenStreetMap and Google Street View open in your browser only when you
                tap them.
              </p>
            </Clause>

            <Clause heading="Permissions the Android app asks for">
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="font-medium text-ink">Precise location</strong>, to place each
                  pothole on the map. It is used only while a drive is recording.
                </li>
                <li>
                  <strong className="font-medium text-ink">Camera</strong>, only if you switch the
                  camera on.
                </li>
                <li>
                  <strong className="font-medium text-ink">Notifications</strong>, to show that a
                  drive is recording, with a Stop button.
                </li>
                <li>
                  <strong className="font-medium text-ink">Foreground service</strong> and{" "}
                  <strong className="font-medium text-ink">keep awake</strong>, so a drive you
                  started keeps recording with the screen off. It stops when you tap Stop. The
                  app does not ask for location in the background at other times.
                </li>
                <li>
                  <strong className="font-medium text-ink">Internet</strong>, for the map, the
                  OpenStreetMap lookups and, if you joined a fleet, Send to fleet, as described above.
                </li>
              </ul>
            </Clause>

            <Clause heading="Keeping and deleting your data">
              <p>
                Drives stay on your phone until you delete them in the app&rsquo;s Data tab or
                uninstall the app. Uninstalling the Android app deletes everything it stored.
              </p>
            </Clause>

            <Clause heading="Third-party software">
              <p>
                The app includes open-source software that runs on your phone, among them React,
                Leaflet and ONNX Runtime Web, plus Capacitor in the Android app. Apart from the
                map and OpenStreetMap lookups above, none of it sends data anywhere.
              </p>
            </Clause>

            <Clause heading="Children">
              <p>The app is a work tool and is not directed at children. It collects no data from anyone.</p>
            </Clause>

            <Clause heading="Changes to this policy">
              <p>
                If this policy changes, the revised version will be posted at this address with
                a new date above.
              </p>
            </Clause>

            <Clause heading="Contact">
              <p>
                Questions about this policy:{" "}
                <a href={`mailto:${FIRM.email}`} className={link}>
                  {FIRM.email}
                </a>
              </p>
              <p className="text-sm">
                Machine Learns Pothole is published by 13097331 Canada Inc., trading as
                Qualiteknik.
              </p>
            </Clause>
          </div>
        </div>
      </section>
    </main>
  );
}
