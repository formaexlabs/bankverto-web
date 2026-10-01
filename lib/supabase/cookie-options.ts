export const AUTH_COOKIE_MAX_AGE=400*24*60*60;

export const AUTH_COOKIE_OPTIONS={
 path:"/",
 sameSite:"lax" as const,
 maxAge:AUTH_COOKIE_MAX_AGE,
 secure:process.env.NODE_ENV==="production",
};
