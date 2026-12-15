import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase/config";

const PUBLIC_ROUTES = new Set([
  "/welcome",
  "/login",
  "/register",
  "/about",
  "/support",
  "/download",
  // PWA plumbing must load BEFORE auth exists: a 307 to /login here makes
  // Chrome refuse the service worker ("script resource is behind a redirect")
  // and hides the offline fallback page — offline resilience dies with it.
  "/sw.js",
  "/offline",
  "/offline.html",
  "/manifest.webmanifest",
]);

function isPublic(pathname: string) {
  if (PUBLIC_ROUTES.has(pathname)) return true;
  if (pathname.startsWith("/invite/")) return true; // referral landing
  if (pathname.startsWith("/api/")) return true; // gateway callbacks etc.
  return false;
}

/**
 * Refreshes the Supabase session cookie on every request and gates member
 * routes. Auth pages redirect logged-in users to the dashboard.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: { name: string; value: string; options: CookieOptions }[],
      ) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  let user: { id: string } | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    // Flaky mobile network: the auth round-trip failed, but the session is
    // probably fine. Do NOT bounce the request to /login — every page's own
    // getDashboard()/isAdmin() gate decides once the network recovers. This
    // stops the "app turns on and off" login flicker on bad connections.
    return NextResponse.next({ request });
  }

  const { pathname } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/register")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
