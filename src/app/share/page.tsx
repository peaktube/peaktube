import Link from "next/link";

export const metadata = { title: "Share to Peak Tube from your iPhone" };

// The ready-made shortcut, signed for anyone to install (built and signed with
// macOS `shortcuts sign --mode anyone`). Swap in an iCloud link here if you make one.
const SHORTCUT_URL = "/Peak%20Tube.shortcut";

const step = "flex gap-3";
const num =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white";

export default function Share() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8">
      <div>
        <h1 className="text-3xl font-black tracking-tight">
          Share from YouTube in one tap
        </h1>
        <p className="mt-1 text-zinc-500">
          Add Peak Tube to your iPhone’s Share menu. Then, when you’re watching
          something great in the YouTube app, tap Share → Peak Tube and it opens
          here, ready to submit.
        </p>
      </div>

      {SHORTCUT_URL ? (
        <section className="flex flex-col gap-4">
          <a
            href={SHORTCUT_URL}
            className="self-start rounded-full bg-red-600 px-6 py-3 font-semibold text-white"
          >
            Add the Peak Tube shortcut
          </a>
          <p className="text-sm text-zinc-500">
            Open this page in Safari on your iPhone and tap the button. If
            Safari asks, tap <b>Download</b>, then open the file. In Shortcuts,
            tap <b>Add Shortcut</b> and you’re done.
          </p>
        </section>
      ) : null}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-zinc-500">
          Button not working? Build it yourself (2 minutes)
        </summary>
        <section className="mt-4 flex flex-col gap-4">
          <ol className="flex flex-col gap-4">
            <li className={step}>
              <span className={num}>1</span>
              <span>
                Open the <b>Shortcuts</b> app and tap <b>+</b> to make a new
                shortcut. Name it <b>Peak Tube</b>.
              </span>
            </li>
            <li className={step}>
              <span className={num}>2</span>
              <span>
                Tap the <b>ⓘ</b> button at the bottom and turn on{" "}
                <b>Show in Share Sheet</b>. Set it to receive <b>URLs</b> and{" "}
                <b>Text</b>.
              </span>
            </li>
            <li className={step}>
              <span className={num}>3</span>
              <span>
                Add the action <b>URL Encode</b>. It fills in{" "}
                <b>Shortcut Input</b> on its own.
              </span>
            </li>
            <li className={step}>
              <span className={num}>4</span>
              <span>
                Add the action <b>Text</b> and type{" "}
                <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">
                  https://peaktube.pages.dev/submit?url=
                </code>
                , then right after it tap the variable button and pick{" "}
                <b>URL Encoded Text</b>.
              </span>
            </li>
            <li className={step}>
              <span className={num}>5</span>
              <span>
                Add the action <b>Open URLs</b>. Done.
              </span>
            </li>
          </ol>
        </section>
      </details>

      <section className="flex flex-col gap-3 rounded-xl bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
        <h2 className="font-semibold">Using it</h2>
        <p>
          In the YouTube app, tap <b>Share</b> under a video, then <b>More</b>{" "}
          (or scroll the row of apps), then <b>Peak Tube</b>.
        </p>
        <p className="text-zinc-500">
          Tip: in the Share menu, tap <b>Edit Actions</b> to move Peak Tube to
          the top.
        </p>
      </section>

      <p className="text-sm text-zinc-500">
        No setup? Copy the link in YouTube, then use the{" "}
        <Link
          href="/submit"
          className="font-medium text-red-600 hover:underline"
        >
          Paste button on the Submit page
        </Link>
        .
      </p>
    </div>
  );
}
