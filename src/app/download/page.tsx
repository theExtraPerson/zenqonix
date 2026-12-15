import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { InstallGuide } from "@/components/pwa/InstallGuide";

export const metadata: Metadata = {
  title: `Get the app | ${brand.name}`,
  description:
    "Install Zenqonix Bots on your home screen — step-by-step for Android, iPhone and desktop.",
};

export default function DownloadPage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col justify-center px-4 py-10">
      <InstallGuide />
    </div>
  );
}
