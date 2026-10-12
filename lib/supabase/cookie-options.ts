// Persistent login cookies should not remain valid on abandoned shared devices for over a year.
// Supabase access and refresh token lifetimes remain controlled by Auth configuration.
export const AUTH_COOKIE_MAX_AGE=30*24*60*60;

export const AUTH_COOKIE_OPTIONS={
 path:"/",
 sameSite:"lax" as const,
 maxAge:AUTH_COOKIE_MAX_AGE,
 secure:process.env.NODE_ENV==="production",
};
