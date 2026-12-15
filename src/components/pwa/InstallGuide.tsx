"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
import {
  detectPlatform,
  getDeferredPrompt,
  initInstallPrompt,
  isInAppBrowser,
  isStandalone,
  promptInstall,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa";

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-sm font-extrabold text-black">
        {n}
      </span>
      <div>
        <p className="text-sm font-bold">{title}</p>
        <p className="text-xs text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}

/**
 * The full install guide: a real "Install now" button when the browser
 * captured the prompt, and exact per-platform steps otherwise.
 */
export function InstallGuide() {
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const platform = detectPlatform();

  useEffect(() => {
    initInstallPrompt();
    setInstalled(isStandalone());
    setDeferred(getDeferredPrompt());
    const unsub = subscribeInstallPrompt(() => {
      setDeferred(getDeferredPrompt());
      setInstalled(isStandalone());
    });
    return unsub;
  }, []);

  async function installNow() {
    const result = await promptInstall();
    if (result === "accepted") {
      setInstalled(true);
    } else if (result === "dismissed") {
      setOutcome("You skipped the prompt — use the steps below to install.");
    } else {
      setOutcome("Install prompt unavailable right now — use the steps below.");
    }
  }

  return (
    <div className="card p-6">
      <div className="mb-5 flex items-center gap-3">
        <img src="/brand/logo.jpg" alt={brand.name} className="h-12 w-12 rounded-xl object-cover ring-1 ring-border" />
        <div>
          <h1 className="text-xl font-extrabold">Get the {brand.shortName} app</h1>
          <p className="text-xs text-muted-foreground">Install it on your home screen — no app store needed.</p>
        </div>
      </div>

      {installed ? (
        <div className="rounded-xl bg-success/10 px-4 py-6 text-center">
          <p className="text-2xl">✅</p>
          <p className="mt-2 font-bold text-success">App installed</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {brand.shortName} is on your home screen. Open it from there to use the app.
          </p>
          <Link href="/" className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            Open dashboard
          </Link>
        </div>
      ) : platform === "ios" ? (
        <div>
          <ol className="space-y-4">
            <Step
              n={1}
              title="Open this page in Safari"
              body="If you're in another browser, tap the address bar and open the site in Safari first."
            />
            <Step
              n={2}
              title='Tap the Share button'
              body="The square with the up arrow, at the bottom of the Safari screen."
            />
            <Step
              n={3}
              title='"Add to Home Screen"'
              body='Scroll the share sheet, tap "Add to Home Screen", then tap "Add" in the top corner.'
            />
          </ol>
          <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            You can also tap Share below and choose "Add to Home Screen" from the sheet.
          </p>
        </div>
      ) : platform === "android" ? (
        <div>
          {deferred ? (
            <>
              <button
                onClick={installNow}
                className="w-full rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground"
              >
                Install now
              </button>
              {outcome && <p className="mt-2 text-xs text-muted-foreground">{outcome}</p>}
            </>
          ) : (
            <p className="mb-4 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              {isInAppBrowser()
                ? "You're in a social app browser — open this page in Chrome to install."
                : "Chrome hasn't offered the one-tap prompt. Install in 3 steps:"}
            </p>
          )}
          <ol className="mt-4 space-y-4">
            <Step n={1} title="Tap the ⋮ menu" body="Three dots at the top-right of Chrome." />
            <Step n={2} title="Tap “Install app”" body='Or "Add to Home screen" on some phones.' />
            <Step n={3} title="Tap Install" body={`${brand.shortName} appears on your home screen.`} />
          </ol>
        </div>
      ) : (
        <div>
          {deferred ? (
            <>
              <button
                onClick={installNow}
                className="w-full rounded-lg bg-primary px-4 py-3 font-bold text-primary-foreground"
              >
                Install now
              </button>
              {outcome && <p className="mt-2 text-xs text-muted-foreground">{outcome}</p>}
            </>
          ) : null}
          <ol className="mt-4 space-y-4">
            <Step n={1} title="Open the browser menu" body="Chrome/Edge: the ⋮ or ••• button, top-right." />
            <Step n={2} title="Choose “Install”" body={`"Install ${brand.shortName}" or "Add to Home screen".`} />
            <Step n={3} title="Launch it" body="The app opens full-screen, like a native app." />
          </ol>
        </div>
      )}

      <div className="mt-6 border-t border-border pt-4 text-center text-sm">
        <Link href="/" className="font-semibold text-accent">
          ← Back to {brand.shortName}
        </Link>
      </div>
    </div>
  );
}
