const redirectOrigin = "https://alphafit.invalid";

type AuthSearchParams = {
  redirect?: string | string[];
  planId?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function getSafeAuthRedirect(searchParams: AuthSearchParams) {
  const redirect = firstValue(searchParams.redirect);

  if (redirect) {
    if (
      !redirect.startsWith("/") ||
      redirect.startsWith("//") ||
      redirect.includes("\\") ||
      /[\u0000-\u001f]/.test(redirect)
    ) {
      return "/";
    }

    try {
      const parsed = new URL(redirect, redirectOrigin);
      if (parsed.origin !== redirectOrigin || parsed.pathname.startsWith("//")) {
        return "/";
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return "/";
    }
  }

  const planId = firstValue(searchParams.planId);
  if (planId) {
    const checkout = new URLSearchParams({ planId });
    return `/membership/checkout?${checkout.toString()}`;
  }

  return "/";
}

export function getAuthSwitchHref(path: "/login" | "/register", redirect: string) {
  if (redirect === "/") return path;
  return `${path}?${new URLSearchParams({ redirect }).toString()}`;
}
