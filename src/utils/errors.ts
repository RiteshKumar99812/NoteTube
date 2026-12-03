/**
 * Translates raw backend / network errors into short, friendly messages
 * a non-technical user can understand and act on.
 */
export function friendlyError(raw: string): string {
  if (!raw) return 'Something went wrong. Please try again.';
  const r = raw.toLowerCase();

  // Rate limit / quota
  if (r.includes('rate_limit') || r.includes('rate limit') || r.includes('tpm') || r.includes('tokens per minute') || r.includes('429'))
    return "We're processing too many requests right now. Please wait 30 seconds and try again.";

  if (r.includes('quota') || r.includes('billing') || r.includes('upgrade'))
    return "The AI service is temporarily over capacity. Please try again in a few minutes.";

  // Token / size limit
  if (r.includes('413') || r.includes('request too large') || r.includes('context') || r.includes('max_tokens') || r.includes('token'))
    return "This video is too long to process in one go. Try selecting a shorter section using the time range picker.";

  // Transcript / caption errors
  if (r.includes('captions turned off') || r.includes('transcripts disabled'))
    return "This video doesn't have captions enabled, so we can't generate notes for it. Try a different video.";

  if (r.includes('no english') || r.includes('no transcript') || r.includes('no captions'))
    return "No English captions were found for this video. Try a video with English subtitles.";

  if (r.includes('unavailable') || r.includes('private') || r.includes('404'))
    return "This video is unavailable or private. Make sure the link is correct and the video is public.";

  // Network errors
  if (r.includes('failed to fetch') || r.includes('network') || r.includes('cannot reach') || r.includes('econnrefused'))
    return "Can't reach the server. Check your internet connection and make sure the backend is running.";

  if (r.includes('timeout') || r.includes('timed out') || r.includes('aborted'))
    return "The request took too long. This can happen with very long videos — try a shorter section.";

  // Auth errors
  if (r.includes('invalid credentials') || r.includes('403'))
    return "Incorrect email or password. Please try again.";

  if (r.includes('verify your email'))
    return "Please verify your email address before signing in. Check your inbox for the verification code.";

  if (r.includes('session revoked') || r.includes('signed in from another'))
    return "You were signed out because your account was used on another device.";

  if (r.includes('401') || r.includes('unauthorized') || r.includes('could not validate'))
    return "Your session has expired. Please sign in again.";

  // Duplicate account
  if (r.includes('email already exists'))
    return "An account with this email already exists. Try signing in instead.";

  if (r.includes('phone number already exists'))
    return "An account with this phone number already exists.";

  // OTP errors
  if (r.includes('invalid code') || r.includes('wrong code'))
    return "That code is incorrect. Double-check and try again.";

  if (r.includes('expired') || r.includes('otp'))
    return "The verification code has expired. Click Resend to get a new one.";

  // LLM / generation errors
  if (r.includes('invalid json') || r.includes('json'))
    return "The AI returned an unexpected response. Please try again.";

  if (r.includes('502') || r.includes('bad gateway') || r.includes('groq') || r.includes('llm'))
    return "The AI service is having trouble right now. Please try again in a moment.";

  if (r.includes('500') || r.includes('internal server'))
    return "Something went wrong on our end. Please try again.";

  // Generic fallback — strip JSON/stack traces before showing
  const stripped = raw
    .replace(/\[Error: Error code: \d+ - /gi, '')
    .replace(/\{'error':.*\}/gs, '')
    .replace(/\{.*\}/gs, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return stripped || 'Something went wrong. Please try again.';
}
